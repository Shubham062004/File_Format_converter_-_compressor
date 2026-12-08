import html2pdf from 'html2pdf.js';
import type { ConversionProgress, MarkdownFileItem } from '../types';
import { normalizePdfFilename, renderSafeMarkdownHtml } from './markdown';

const PDF_MARGIN_MM: [number, number, number, number] = [16, 16, 16, 16];
const IMAGE_LOAD_TIMEOUT_MS = 8000;

interface PageSizeInfo {
  k: number;
  inner: {
    width: number;
    height: number;
    ratio: number;
  };
}

interface JsPdfDoc {
  internal: {
    getNumberOfPages: () => number;
  };
  addPage: () => JsPdfDoc;
  addImage: (
    imageData: string,
    format: string,
    x: number,
    y: number,
    width: number,
    height: number
  ) => JsPdfDoc;
  setPage: (pageNumber: number) => JsPdfDoc;
  link: (
    x: number,
    y: number,
    w: number,
    h: number,
    options: { url: string }
  ) => JsPdfDoc;
  output: (type: 'blob') => Blob;
}

interface CollectedLink {
  page: number;
  left: number;
  top: number;
  width: number;
  height: number;
  url: string;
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

function cleanupHtml2PdfOverlays(): void {
  document.querySelectorAll('.html2pdf__overlay').forEach((overlay) => {
    overlay.remove();
  });
}

function replaceWithImageFallback(img: HTMLImageElement, src: string): void {
  const fallback = document.createElement('div');
  fallback.className = 'pdf-image-fallback';
  const alt = img.getAttribute('alt')?.trim();
  fallback.textContent = alt
    ? `Image unavailable: ${alt}`
    : src
      ? `Image unavailable (${src})`
      : 'Image unavailable';
  img.replaceWith(fallback);
}

async function prepareSectionImages(sectionRoot: HTMLElement): Promise<void> {
  const images = Array.from(sectionRoot.querySelectorAll('img'));
  if (images.length === 0) return;

  await Promise.all(
    images.map(
      (img) =>
        new Promise<void>((resolve) => {
          const src = img.getAttribute('src')?.trim() ?? '';
          if (!src) {
            replaceWithImageFallback(img, src);
            resolve();
            return;
          }

          let settled = false;
          const finish = (ok: boolean) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            img.onload = null;
            img.onerror = null;
            if (!ok) {
              replaceWithImageFallback(img, src);
            }
            resolve();
          };

          const timer = window.setTimeout(() => {
            finish(false);
          }, IMAGE_LOAD_TIMEOUT_MS);

          img.onload = () => finish(img.naturalWidth > 0);
          img.onerror = () => finish(false);

          if (/^https?:/i.test(src)) {
            img.removeAttribute('src');
            img.crossOrigin = 'anonymous';
            img.src = src;
          } else if (img.complete) {
            finish(img.naturalWidth > 0);
          }
        })
    )
  );
}

function normalizeListsForRender(sectionRoot: HTMLElement): void {
  sectionRoot.querySelectorAll('ul, ol').forEach((list) => {
    const isOrdered = list.tagName === 'OL';
    const startAttr = isOrdered ? Number(list.getAttribute('start') ?? '1') : 1;
    const startNum = Number.isFinite(startAttr) ? startAttr : 1;
    let index = 0;

    Array.from(list.children).forEach((child) => {
      if (child.tagName !== 'LI') return;
      const li = child as HTMLLIElement;
      const hasTaskCheckbox = Boolean(
        li.querySelector(
          ':scope > input[type="checkbox"], :scope > p:first-child > input[type="checkbox"]'
        )
      );

      if (hasTaskCheckbox) {
        li.classList.add('pdf-task-item');
        index += 1;
        return;
      }

      const marker = document.createElement('span');
      marker.className = 'pdf-list-marker';
      marker.setAttribute('aria-hidden', 'true');
      marker.textContent = isOrdered ? `${startNum + index}.` : '•';
      li.prepend(marker);
      index += 1;
    });
  });
}

function buildSectionElement(markdown: string): HTMLDivElement {
  const wrapper = document.createElement('div');
  wrapper.className = 'pdf-document';

  const section = document.createElement('section');
  section.className = 'pdf-section';
  section.innerHTML = renderSafeMarkdownHtml(markdown);
  normalizeListsForRender(section);

  wrapper.appendChild(section);
  return wrapper;
}

function collectLinksFromContainer(
  container: HTMLElement,
  pageSize: PageSizeInfo,
  startPageOffset: number
): CollectedLink[] {
  const pxToUnit = (px: number) => (px * 72) / 96 / pageSize.k;
  const containerRect = container.getBoundingClientRect();
  const containerLeft = pxToUnit(containerRect.left);
  const containerTop = pxToUnit(containerRect.top);
  const links: CollectedLink[] = [];

  container.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((anchor) => {
    const href = anchor.getAttribute('href')?.trim();
    if (!href) return;

    const rects = anchor.getClientRects();
    for (let i = 0; i < rects.length; i++) {
      const rect = rects[i];
      if (rect.width <= 0 || rect.height <= 0) continue;

      const leftUnit = pxToUnit(rect.left) - containerLeft;
      const topUnit = pxToUnit(rect.top) - containerTop;
      const relPage = Math.floor(topUnit / pageSize.inner.height) + 1;

      links.push({
        page: startPageOffset + relPage,
        left: PDF_MARGIN_MM[1] + leftUnit,
        top: PDF_MARGIN_MM[0] + (topUnit % pageSize.inner.height),
        width: pxToUnit(rect.width),
        height: pxToUnit(rect.height),
        url: anchor.href,
      });
    }
  });

  return links;
}

function appendCanvasPagesToPdf(
  pdf: JsPdfDoc,
  canvas: HTMLCanvasElement,
  pageSize: PageSizeInfo,
  links: CollectedLink[]
): void {
  if (canvas.width === 0 || canvas.height === 0) return;

  const pxFullHeight = canvas.height;
  const pxPageHeight = Math.max(
    1,
    Math.floor(canvas.width * pageSize.inner.ratio)
  );
  const nPages = Math.ceil(pxFullHeight / pxPageHeight);

  const pageCanvas = document.createElement('canvas');
  const pageCtx = pageCanvas.getContext('2d');
  if (!pageCtx) {
    throw new Error('Unable to acquire 2D canvas context for PDF slicing.');
  }

  pageCanvas.width = canvas.width;

  for (let page = 0; page < nPages; page++) {
    const isPartialLast =
      page === nPages - 1 && pxFullHeight % pxPageHeight !== 0;
    const sliceHeight = isPartialLast
      ? pxFullHeight % pxPageHeight
      : pxPageHeight;
    const renderHeightMm = isPartialLast
      ? (sliceHeight * pageSize.inner.width) / pageCanvas.width
      : pageSize.inner.height;

    pageCanvas.height = sliceHeight;
    pageCtx.fillStyle = '#ffffff';
    pageCtx.fillRect(0, 0, pageCanvas.width, sliceHeight);
    pageCtx.drawImage(
      canvas,
      0,
      page * pxPageHeight,
      pageCanvas.width,
      sliceHeight,
      0,
      0,
      pageCanvas.width,
      sliceHeight
    );

    pdf.addPage();
    const imgData = pageCanvas.toDataURL('image/jpeg', 0.96);
    pdf.addImage(
      imgData,
      'jpeg',
      PDF_MARGIN_MM[1],
      PDF_MARGIN_MM[0],
      pageSize.inner.width,
      renderHeightMm
    );
  }

  const totalPages = pdf.internal.getNumberOfPages();
  for (const link of links) {
    if (link.page >= 1 && link.page <= totalPages) {
      pdf.setPage(link.page);
      pdf.link(link.left, link.top, link.width, link.height, {
        url: link.url,
      });
    }
  }
  pdf.setPage(totalPages);
}

function createHtml2PdfOptions(filename: string) {
  return {
    margin: PDF_MARGIN_MM,
    filename,
    image: { type: 'jpeg' as const, quality: 0.96 },
    enableLinks: true,
    pagebreak: {
      mode: ['css', 'legacy'],
      avoid: ['pre', 'blockquote', 'tr', 'img', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'],
    },
    html2canvas: {
      scale: 2,
      useCORS: true,
      allowTaint: false,
      backgroundColor: '#ffffff',
      logging: false,
      onclone: (clonedDoc: Document) => {
        clonedDoc.getElementById('root')?.remove();
        clonedDoc.documentElement.style.backgroundColor = '#ffffff';
        clonedDoc.body.style.backgroundColor = '#ffffff';
        clonedDoc.body.style.color = '#111827';
      },
    },
    jsPDF: {
      unit: 'mm',
      format: 'a4',
      orientation: 'portrait' as const,
    },
  };
}

export async function generateCombinedPdf(
  files: MarkdownFileItem[],
  requestedFilename: string,
  onProgress: (progress: ConversionProgress) => void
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
  const options = createHtml2PdfOptions(filename);
  const total = nonEmptyFiles.length;

  let combinedPdf: JsPdfDoc | null = null;

  onProgress({
    phase: 'preparing',
    currentFile: 0,
    totalFiles: total,
    label: 'Preparing Markdown sections...',
  });
  await yieldToUi();

  try {
    for (let i = 0; i < total; i++) {
      const file = nonEmptyFiles[i];

      onProgress({
        phase: 'rendering',
        currentFile: i + 1,
        totalFiles: total,
        label: `Converting ${file.name} (${i + 1} of ${total})...`,
      });
      await yieldToUi();

      const sectionEl = buildSectionElement(file.content);
      await prepareSectionImages(sectionEl);

      const worker = html2pdf().set(options).from(sectionEl);

      if (i === 0) {
        const atPdf = worker.toPdf();
        await atPdf;
        combinedPdf = (await atPdf.get('pdf')) as JsPdfDoc;
      } else if (combinedPdf) {
        const startPageOffset = combinedPdf.internal.getNumberOfPages();
        const atContainer = worker.toContainer();
        await atContainer;

        const container = (await atContainer.get('container')) as HTMLElement;
        const pageSize = (await atContainer.get('pageSize')) as PageSizeInfo;
        const links = collectLinksFromContainer(
          container,
          pageSize,
          startPageOffset
        );

        const atCanvas = atContainer.toCanvas();
        await atCanvas;
        const canvas = (await atCanvas.get('canvas')) as HTMLCanvasElement;
        appendCanvasPagesToPdf(combinedPdf, canvas, pageSize, links);
      }
    }

    if (!combinedPdf) {
      throw new Error('PDF generation did not produce an output document.');
    }

    const blob = combinedPdf.output('blob');
    const pageCount = combinedPdf.internal.getNumberOfPages();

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
  } finally {
    cleanupHtml2PdfOverlays();
  }
}
