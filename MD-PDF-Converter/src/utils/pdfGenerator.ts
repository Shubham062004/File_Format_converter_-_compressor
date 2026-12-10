import type { TokensList } from 'marked';
import type { Content, Node, NodeQueries, TDocumentDefinitions } from 'pdfmake/interfaces';
import type { ConversionProgress, MarkdownFileItem } from '../types';
import { normalizePdfFilename, tokenizeMarkdown } from './markdown';
import { ensurePdfFontsLoaded, PDF_BODY_FONT } from './pdfFonts';
import {
  collectImageSourcesFromTokens,
  convertMarkdownTokensToPdfContent,
  isSupportedImageSrc,
  PDF_BODY_FONT_SIZE,
  PDF_COLORS,
  PDF_PAGE_MARGINS,
  PDF_PAGE_SIZE,
  type ResolvedImageMap,
  type ResolvedPdfImage,
} from './markdownToPdf';

const IMAGE_LOAD_TIMEOUT_MS = 6000;
const IMAGE_CONCURRENCY = 6;
const DIRECT_RASTER_DATA_URL_RE = /^data:image\/(png|jpe?g);base64,/i;

export interface PdfGenerationOptions {
  includeFilenameHeading?: boolean;
}

export interface PdfGenerationResult {
  blob: Blob;
  filename: string;
  pageCount: number;
  skippedEmptyCount: number;
}

function yieldToUi(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve, 0));
  });
}

function loadSinglePdfImage(
  src: string,
  imageKey: string
): Promise<ResolvedPdfImage> {
  if (!isSupportedImageSrc(src)) {
    return Promise.resolve({ ok: false });
  }

  return new Promise<ResolvedPdfImage>((resolve) => {
    const img = new Image();
    let settled = false;

    const finish = (result: ResolvedPdfImage) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      resolve(result);
    };

    const timer = window.setTimeout(() => {
      finish({ ok: false });
    }, IMAGE_LOAD_TIMEOUT_MS);

    img.onload = () => {
      const width = img.naturalWidth;
      const height = img.naturalHeight;
      if (width <= 0 || height <= 0) {
        finish({ ok: false });
        return;
      }

      if (DIRECT_RASTER_DATA_URL_RE.test(src)) {
        finish({
          ok: true,
          imageKey,
          dataUrl: src,
          width,
          height,
        });
        return;
      }

      try {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish({ ok: false });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const pngDataUrl = canvas.toDataURL('image/png');
        finish({
          ok: true,
          imageKey,
          dataUrl: pngDataUrl,
          width,
          height,
        });
      } catch {
        // Cross-origin image tainted the canvas or failed encoding; fall back to text box
        finish({ ok: false });
      }
    };

    img.onerror = () => finish({ ok: false });

    if (/^https?:/i.test(src)) {
      img.crossOrigin = 'anonymous';
    }
    img.src = src;
  });
}

async function resolveAllImages(
  sources: string[]
): Promise<{ resolvedMap: ResolvedImageMap; imageDictionary: Record<string, string> }> {
  const resolvedMap: ResolvedImageMap = new Map();
  const imageDictionary: Record<string, string> = {};

  if (sources.length === 0) {
    return { resolvedMap, imageDictionary };
  }

  let cursor = 0;
  const workerCount = Math.min(IMAGE_CONCURRENCY, sources.length);

  const runWorker = async () => {
    while (cursor < sources.length) {
      const index = cursor;
      cursor += 1;
      const src = sources[index];
      const imageKey = `md_img_${index}`;
      const resolved = await loadSinglePdfImage(src, imageKey);
      resolvedMap.set(src, resolved);
      if (resolved.ok && resolved.dataUrl) {
        imageDictionary[imageKey] = resolved.dataUrl;
      }
    }
  };

  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
  return { resolvedMap, imageDictionary };
}

function shouldBreakBeforeHeading(currentNode: Node, nodeQueries: NodeQueries): boolean {
  if (currentNode.headlineLevel === undefined) {
    return false;
  }

  const prevNodes = nodeQueries
    .getPreviousNodesOnPage()
    .filter((node) => node.style !== 'headingRule');
  if (prevNodes.length === 0) {
    return false;
  }

  const followingNodes = nodeQueries
    .getFollowingNodesOnPage()
    .filter((node) => node.style !== 'headingRule');
  const nextPageNodes = nodeQueries
    .getNodesOnNextPage()
    .filter((node) => node.style !== 'headingRule');

  if (nextPageNodes.length === 0 || nextPageNodes[0].pageBreak === 'before') {
    return false;
  }

  const hasBodyContentAfter = followingNodes.some(
    (node) => node.headlineLevel === undefined
  );
  return !hasBodyContentAfter;
}

export async function generateCombinedPdf(
  files: MarkdownFileItem[],
  requestedFilename: string,
  onProgress: (progress: ConversionProgress) => void,
  options?: PdfGenerationOptions
): Promise<PdfGenerationResult> {
  if (files.length === 0) {
    throw new Error('Select at least one Markdown file before converting.');
  }

  const nonEmptyFiles = files.filter((file) => !file.isEmpty);
  const skippedEmptyCount = files.length - nonEmptyFiles.length;

  if (nonEmptyFiles.length === 0) {
    throw new Error(
      'All selected Markdown files are empty. Add content to at least one file to generate a PDF.'
    );
  }

  const filename = normalizePdfFilename(requestedFilename);
  const total = nonEmptyFiles.length;
  const includeFilenameHeading = Boolean(options?.includeFilenameHeading);

  onProgress({
    phase: 'preparing',
    currentFile: 0,
    totalFiles: total,
    label: 'Loading PDF fonts and parsing Markdown...',
  });
  await yieldToUi();

  const pdfMake = await ensurePdfFontsLoaded();

  const tokenizedFiles: Array<{ file: MarkdownFileItem; tokens: TokensList }> = [];
  const uniqueImageSources = new Set<string>();

  for (let i = 0; i < total; i++) {
    const file = nonEmptyFiles[i];
    const tokens = tokenizeMarkdown(file.content);
    tokenizedFiles.push({ file, tokens });

    for (const src of collectImageSourcesFromTokens(tokens)) {
      uniqueImageSources.add(src);
    }

    if ((i + 1) % 8 === 0) {
      await yieldToUi();
    }
  }

  const imageSourceList = Array.from(uniqueImageSources);
  if (imageSourceList.length > 0) {
    onProgress({
      phase: 'preparing',
      currentFile: 0,
      totalFiles: total,
      label: `Resolving ${imageSourceList.length} embedded ${
        imageSourceList.length === 1 ? 'image' : 'images'
      }...`,
    });
    await yieldToUi();
  }

  const { resolvedMap, imageDictionary } = await resolveAllImages(imageSourceList);

  const combinedContent: Content[] = [];
  let hasPriorContent = false;

  for (let i = 0; i < total; i++) {
    const { file, tokens } = tokenizedFiles[i];

    onProgress({
      phase: 'rendering',
      currentFile: i + 1,
      totalFiles: total,
      label: `Converting ${file.name} (${i + 1} of ${total})...`,
    });

    const sectionBlocks = convertMarkdownTokensToPdfContent(tokens, resolvedMap, {
      filename: file.name,
      includeFilenameHeading,
      startOnNewPage: hasPriorContent,
    });

    if (sectionBlocks.length > 0) {
      combinedContent.push(...sectionBlocks);
      hasPriorContent = true;
    }

    if ((i + 1) % 5 === 0 || i === total - 1) {
      await yieldToUi();
    }
  }

  if (combinedContent.length === 0) {
    throw new Error(
      'No printable Markdown content was found in the selected files.'
    );
  }

  onProgress({
    phase: 'rendering',
    currentFile: total,
    totalFiles: total,
    label: 'Generating text-based PDF...',
  });
  await yieldToUi();

  let measuredPageCount = 0;

  const docDefinition: TDocumentDefinitions = {
    pageSize: PDF_PAGE_SIZE,
    pageMargins: PDF_PAGE_MARGINS,
    compress: true,
    info: {
      title: filename.replace(/\.pdf$/i, ''),
      creator: 'Markdown to PDF',
      producer: 'pdfmake',
    },
    defaultStyle: {
      font: PDF_BODY_FONT,
      fontSize: PDF_BODY_FONT_SIZE,
      color: PDF_COLORS.textPrimary,
      lineHeight: 1.4,
    },
    styles: {
      headingRule: {},
    },
    images: imageDictionary,
    content: combinedContent,
    pageBreakBefore: shouldBreakBeforeHeading,
    footer: (currentPage: number, pageCount: number) => {
      measuredPageCount = pageCount;
      return {
        text: `Page ${currentPage} of ${pageCount}`,
        alignment: 'center',
        font: PDF_BODY_FONT,
        fontSize: 8.5,
        color: PDF_COLORS.textMuted,
        margin: [PDF_PAGE_MARGINS[0], 12, PDF_PAGE_MARGINS[2], 0],
      };
    },
  };

  const createdPdf = pdfMake.createPdf(docDefinition);
  const blob = await createdPdf.getBlob();
  const pageCount = Math.max(1, measuredPageCount);

  onProgress({
    phase: 'done',
    currentFile: total,
    totalFiles: total,
    label: `Combined PDF ready (${pageCount} ${pageCount === 1 ? 'page' : 'pages'}).`,
  });

  return {
    blob,
    filename,
    pageCount,
    skippedEmptyCount,
  };
}
