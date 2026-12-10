import type { Token, Tokens, TokensList } from 'marked';
import type {
  Content,
  ContentOrderedList,
  ContentTable,
  ContentText,
  ContentUnorderedList,
  CustomTableLayout,
  OrderedListElement,
  TableCell,
  UnorderedListElement,
} from 'pdfmake/interfaces';
import { decodeHtmlEntities } from './markdown';
import { PDF_BODY_FONT, PDF_MONO_FONT } from './pdfFonts';

export const PDF_PAGE_SIZE = 'A4' as const;
export const PDF_PAGE_WIDTH_PT = 595.28;
export const PDF_PAGE_MARGINS: [number, number, number, number] = [45, 48, 45, 50];
export const PDF_INNER_WIDTH_PT =
  PDF_PAGE_WIDTH_PT - PDF_PAGE_MARGINS[0] - PDF_PAGE_MARGINS[2];
export const PDF_MAX_IMAGE_HEIGHT_PT = 500;

const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpe?g|gif|webp|bmp|avif|svg\+xml);/i;
const SAFE_LINK_RE = /^(https?:|mailto:|tel:)/i;
const HTML_COMMENT_RE = /<!--[\s\S]*?-->/g;

export const PDF_COLORS = {
  textPrimary: '#1e293b',
  heading: '#0f172a',
  textMuted: '#64748b',
  quoteText: '#475569',
  quoteBg: '#f8fafc',
  quoteBorder: '#94a3b8',
  codeBg: '#f8fafc',
  codeBorder: '#e2e8f0',
  inlineCodeBg: '#f1f5f9',
  tableHeaderBg: '#f1f5f9',
  tableStripeBg: '#f8fafc',
  tableBorder: '#cbd5e1',
  tableHeaderBorder: '#94a3b8',
  link: '#1d4ed8',
  hr: '#cbd5e1',
  taskChecked: '#0f766e',
  fallbackBg: '#f8fafc',
  fallbackBorder: '#cbd5e1',
  fileBannerBg: '#f1f5f9',
  fileBannerBorder: '#cbd5e1',
} as const;

export const PDF_BODY_FONT_SIZE = 10;

export interface ResolvedPdfImage {
  ok: boolean;
  imageKey?: string;
  dataUrl?: string;
  width?: number;
  height?: number;
}

export type ResolvedImageMap = Map<string, ResolvedPdfImage>;

interface BlockContext {
  availableWidth: number;
  listDepth: number;
  insideContainer: boolean;
  resolvedImages: ResolvedImageMap;
}

interface InlineStyle {
  bold?: boolean;
  italics?: boolean;
  decoration?: 'underline' | 'lineThrough';
  isCode?: boolean;
  link?: string;
  color?: string;
  sup?: boolean;
  sub?: boolean;
  fontSize?: number;
  baseFontSize: number;
}

type InlineOutputItem =
  | { kind: 'text'; span: ContentText }
  | { kind: 'image'; node: Content };

interface HtmlTagFrame {
  tag: string;
  stylePatch: Partial<InlineStyle>;
}

const HEADING_TYPOGRAPHY: Record<
  number,
  { fontSize: number; color: string; lineHeight: number; marginTop: number; marginBottom: number }
> = {
  1: { fontSize: 19, color: PDF_COLORS.heading, lineHeight: 1.25, marginTop: 14, marginBottom: 4 },
  2: { fontSize: 15, color: PDF_COLORS.heading, lineHeight: 1.25, marginTop: 12, marginBottom: 3 },
  3: { fontSize: 12.5, color: PDF_COLORS.heading, lineHeight: 1.3, marginTop: 10, marginBottom: 4 },
  4: { fontSize: 11, color: PDF_COLORS.textPrimary, lineHeight: 1.3, marginTop: 9, marginBottom: 3 },
  5: { fontSize: 10, color: '#334155', lineHeight: 1.35, marginTop: 8, marginBottom: 3 },
  6: { fontSize: 9.5, color: PDF_COLORS.quoteText, lineHeight: 1.35, marginTop: 8, marginBottom: 3 },
};

const BLOCKQUOTE_LAYOUT: CustomTableLayout = {
  hLineWidth: () => 0,
  vLineWidth: (colIndex) => (colIndex === 0 ? 3 : 0),
  vLineColor: () => PDF_COLORS.quoteBorder,
  fillColor: () => PDF_COLORS.quoteBg,
  paddingLeft: () => 11,
  paddingRight: () => 10,
  paddingTop: (rowIndex) => (rowIndex === 0 ? 7 : 2),
  paddingBottom: (rowIndex, node) =>
    rowIndex === node.table.body.length - 1 ? 7 : 2,
};

const CODE_BLOCK_LAYOUT: CustomTableLayout = {
  hLineWidth: (rowIndex, node) =>
    rowIndex === 0 || rowIndex === node.table.body.length ? 0.75 : 0,
  vLineWidth: () => 0.75,
  hLineColor: () => PDF_COLORS.codeBorder,
  vLineColor: () => PDF_COLORS.codeBorder,
  fillColor: () => PDF_COLORS.codeBg,
  paddingLeft: () => 10,
  paddingRight: () => 10,
  paddingTop: (rowIndex) => (rowIndex === 0 ? 8 : 0.5),
  paddingBottom: (rowIndex, node) =>
    rowIndex === node.table.body.length - 1 ? 8 : 0.5,
};

const MARKDOWN_TABLE_LAYOUT: CustomTableLayout = {
  hLineWidth: (rowIndex) => (rowIndex === 1 ? 1.1 : 0.65),
  vLineWidth: () => 0.65,
  hLineColor: (rowIndex) =>
    rowIndex === 1 ? PDF_COLORS.tableHeaderBorder : PDF_COLORS.tableBorder,
  vLineColor: () => PDF_COLORS.tableBorder,
  fillColor: (rowIndex) => {
    if (rowIndex === 0) return PDF_COLORS.tableHeaderBg;
    return rowIndex % 2 === 0 ? PDF_COLORS.tableStripeBg : null;
  },
  paddingLeft: () => 6,
  paddingRight: () => 6,
  paddingTop: () => 5,
  paddingBottom: () => 5,
};

const FILE_BANNER_LAYOUT: CustomTableLayout = {
  hLineWidth: (rowIndex, node) =>
    rowIndex === 0 || rowIndex === node.table.body.length ? 0.75 : 0,
  vLineWidth: () => 0.75,
  hLineColor: () => PDF_COLORS.fileBannerBorder,
  vLineColor: () => PDF_COLORS.fileBannerBorder,
  fillColor: () => PDF_COLORS.fileBannerBg,
  paddingLeft: () => 10,
  paddingRight: () => 10,
  paddingTop: () => 5,
  paddingBottom: () => 5,
};

const IMAGE_FALLBACK_LAYOUT: CustomTableLayout = {
  hLineWidth: () => 0.75,
  vLineWidth: () => 0.75,
  hLineColor: () => PDF_COLORS.fallbackBorder,
  vLineColor: () => PDF_COLORS.fallbackBorder,
  fillColor: () => PDF_COLORS.fallbackBg,
  paddingLeft: () => 10,
  paddingRight: () => 10,
  paddingTop: () => 7,
  paddingBottom: () => 7,
};

export function isSupportedImageSrc(rawSrc: string): boolean {
  const src = rawSrc.trim();
  if (!src) return false;
  if (/^https?:\/\//i.test(src)) return true;
  if (/^data:/i.test(src)) {
    return SAFE_DATA_IMAGE_RE.test(src);
  }
  return false;
}

function sanitizeSafeLink(rawHref: string | undefined | null): string | undefined {
  if (!rawHref) return undefined;
  const trimmed = decodeHtmlEntities(rawHref.trim());
  if (!trimmed || !SAFE_LINK_RE.test(trimmed)) return undefined;
  return trimmed;
}

function parseHtmlImgElements(html: string): Array<{ src: string; alt: string }> {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return Array.from(doc.querySelectorAll('img')).map((img) => ({
    src: (img.getAttribute('src') ?? '').trim(),
    alt: (img.getAttribute('alt') ?? '').trim(),
  }));
}

function extractHtmlText(html: string): string {
  const withoutComments = html.replace(HTML_COMMENT_RE, '').trim();
  if (!withoutComments) return '';
  const doc = new DOMParser().parseFromString(withoutComments, 'text/html');
  return (doc.body.textContent ?? '').replace(/\r?\n/g, ' ').trim();
}

/**
 * Collects all unique Markdown and HTML <img> URLs from parsed token trees
 * so they can be resolved once before PDF layout begins.
 */
export function collectImageSourcesFromTokens(tokens: Token[]): string[] {
  const sources = new Set<string>();

  const walk = (list: Token[]) => {
    for (const token of list) {
      if (token.type === 'image') {
        const imgToken = token as Tokens.Image;
        const src = decodeHtmlEntities(imgToken.href ?? '').trim();
        if (src) sources.add(src);
      } else if (token.type === 'html') {
        const htmlToken = token as Tokens.HTML;
        const stripped = htmlToken.text.replace(HTML_COMMENT_RE, '');
        if (/<img\b/i.test(stripped)) {
          for (const img of parseHtmlImgElements(stripped)) {
            if (img.src) sources.add(img.src);
          }
        }
      } else if (token.type === 'table') {
        const tableToken = token as Tokens.Table;
        for (const headerCell of tableToken.header) {
          walk(headerCell.tokens);
        }
        for (const row of tableToken.rows) {
          for (const cell of row) {
            walk(cell.tokens);
          }
        }
      } else if (token.type === 'list') {
        const listToken = token as Tokens.List;
        for (const item of listToken.items) {
          walk(item.tokens);
        }
      }

      if ('tokens' in token && Array.isArray(token.tokens)) {
        walk(token.tokens);
      }
    }
  };

  walk(tokens);
  return Array.from(sources);
}

function splitLongUnbrokenRuns(
  text: string,
  maxRunChars: number,
  leafProps: Omit<ContentText, 'text'>
): ContentText[] {
  if (!text) return [];
  if (text.length <= maxRunChars) {
    return [{ text, ...leafProps }];
  }

  const result: ContentText[] = [];
  const parts = text.split(/(\s+)/);
  let normalBuffer = '';

  const flushNormal = () => {
    if (normalBuffer) {
      result.push({ text: normalBuffer, ...leafProps });
      normalBuffer = '';
    }
  };

  for (const part of parts) {
    if (!part) continue;
    if (/^\s+$/.test(part) || Array.from(part).length <= maxRunChars) {
      normalBuffer += part;
    } else {
      flushNormal();
      result.push({
        text: part,
        ...leafProps,
        wordBreak: 'break-all',
      });
    }
  }

  flushNormal();
  return result;
}

function buildLeafSpanProps(style: InlineStyle): Omit<ContentText, 'text'> {
  const props: Omit<ContentText, 'text'> = {};

  if (style.isCode) {
    props.font = PDF_MONO_FONT;
    props.fontSize = Math.round(style.baseFontSize * 0.88 * 10) / 10;
    props.background = PDF_COLORS.inlineCodeBg;
    props.color = style.link ? PDF_COLORS.link : PDF_COLORS.heading;
  } else {
    props.font = PDF_BODY_FONT;
    if (style.fontSize !== undefined) {
      props.fontSize = style.fontSize;
    }
    if (style.link) {
      props.color = PDF_COLORS.link;
    } else if (style.color) {
      props.color = style.color;
    }
  }

  if (style.bold) props.bold = true;
  if (style.italics) props.italics = true;
  if (style.decoration) {
    props.decoration = style.decoration;
  } else if (style.link) {
    props.decoration = 'underline';
  }
  if (style.link) props.link = style.link;
  if (style.sup) props.sup = true;
  if (style.sub) props.sub = true;

  return props;
}

function mergeStyle(base: InlineStyle, patch: Partial<InlineStyle>): InlineStyle {
  return {
    ...base,
    ...patch,
    baseFontSize: patch.baseFontSize ?? base.baseFontSize,
  };
}

function parseOpeningHtmlTag(rawTag: string): HtmlTagFrame | null {
  const trimmed = rawTag.trim();
  const match = /^<([a-zA-Z0-9]+)(?:\s+([^>]*))?>$/.exec(trimmed);
  if (!match) return null;

  const tag = match[1].toLowerCase();
  const attrs = match[2] ?? '';

  switch (tag) {
    case 'b':
    case 'strong':
      return { tag, stylePatch: { bold: true } };
    case 'i':
    case 'em':
      return { tag, stylePatch: { italics: true } };
    case 'u':
      return { tag, stylePatch: { decoration: 'underline' } };
    case 's':
    case 'del':
    case 'strike':
      return { tag, stylePatch: { decoration: 'lineThrough' } };
    case 'code':
    case 'kbd':
      return { tag, stylePatch: { isCode: true } };
    case 'sup':
      return { tag, stylePatch: { sup: true } };
    case 'sub':
      return { tag, stylePatch: { sub: true } };
    case 'a': {
      const hrefMatch = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
      const rawHref = hrefMatch?.[1] ?? hrefMatch?.[2] ?? hrefMatch?.[3] ?? '';
      const safeHref = sanitizeSafeLink(rawHref);
      if (!safeHref) return { tag, stylePatch: {} };
      return {
        tag,
        stylePatch: {
          link: safeHref,
          color: PDF_COLORS.link,
          decoration: 'underline',
        },
      };
    }
    default:
      return null;
  }
}

function parseClosingHtmlTag(rawTag: string): string | null {
  const match = /^<\/([a-zA-Z0-9]+)\s*>$/.exec(rawTag.trim());
  return match ? match[1].toLowerCase() : null;
}

function extractPlainTextFromTokens(tokens: Token[] | undefined): string {
  if (!tokens || tokens.length === 0) return '';
  let text = '';
  for (const token of tokens) {
    switch (token.type) {
      case 'text': {
        const t = token as Tokens.Text;
        if (t.tokens && t.tokens.length > 0) {
          text += extractPlainTextFromTokens(t.tokens);
        } else {
          text += decodeHtmlEntities(t.text).replace(/\r?\n/g, ' ');
        }
        break;
      }
      case 'escape':
        text += (token as Tokens.Escape).text;
        break;
      case 'codespan':
        text += (token as Tokens.Codespan).text.replace(/\r?\n/g, ' ');
        break;
      case 'br':
        text += ' ';
        break;
      case 'image':
        text += (token as Tokens.Image).text || '';
        break;
      case 'html': {
        const html = (token as Tokens.HTML).text;
        if (/^<br\s*\/?>$/i.test(html.trim())) {
          text += ' ';
        }
        break;
      }
      default:
        if ('tokens' in token && Array.isArray(token.tokens)) {
          text += extractPlainTextFromTokens(token.tokens);
        } else if ('text' in token && typeof token.text === 'string') {
          text += decodeHtmlEntities(token.text);
        }
    }
  }
  return text;
}

function buildImageFallbackNode(src: string, alt: string): Content {
  const cleanAlt = alt.trim();
  const cleanSrc = src.trim();
  const message = cleanAlt
    ? `Image unavailable: ${cleanAlt}`
    : cleanSrc
      ? `Image unavailable (${cleanSrc})`
      : 'Image unavailable';

  return {
    table: {
      widths: ['*'],
      dontBreakRows: true,
      body: [
        [
          {
            text: message,
            fontSize: 9,
            color: PDF_COLORS.textMuted,
            italics: true,
          },
        ],
      ],
    },
    layout: IMAGE_FALLBACK_LAYOUT,
    margin: [0, 6, 0, 6],
  };
}

function buildImageContentNode(
  rawSrc: string,
  rawAlt: string,
  ctx: BlockContext,
  link?: string
): Content {
  const src = decodeHtmlEntities(rawSrc).trim();
  const alt = decodeHtmlEntities(rawAlt).trim();
  const resolved = ctx.resolvedImages.get(src);

  if (!resolved || !resolved.ok || !resolved.imageKey) {
    const fallback = buildImageFallbackNode(src, alt);
    return fallback;
  }

  const maxWidth = Math.max(48, Math.min(ctx.availableWidth, 465));
  const maxHeight = PDF_MAX_IMAGE_HEIGHT_PT;
  const naturalWidth = resolved.width && resolved.width > 0 ? resolved.width : maxWidth;
  const naturalHeight = resolved.height && resolved.height > 0 ? resolved.height : maxHeight;

  // Preserve intrinsic size when small (96 CSS px -> 72 PDF pt), clamping within [maxWidth, maxHeight]
  const intrinsicPtWidth = (naturalWidth * 72) / 96;
  const intrinsicPtHeight = (naturalHeight * 72) / 96;
  const scale = Math.min(
    1,
    maxWidth / intrinsicPtWidth,
    maxHeight / intrinsicPtHeight
  );
  const fitWidth = Math.max(24, Math.round(intrinsicPtWidth * scale * 10) / 10);
  const fitHeight = Math.max(24, Math.round(intrinsicPtHeight * scale * 10) / 10);

  return {
    image: resolved.imageKey,
    fit: [fitWidth, fitHeight],
    ...(link ? { link } : {}),
    margin: [0, 6, 0, 6],
  };
}

function convertInlineTokens(
  tokens: Token[],
  baseStyle: InlineStyle,
  ctx: BlockContext,
  maxRunChars: number
): InlineOutputItem[] {
  const output: InlineOutputItem[] = [];
  const htmlStack: HtmlTagFrame[] = [];

  const getActiveStyle = (): InlineStyle => {
    let active = baseStyle;
    for (const frame of htmlStack) {
      active = mergeStyle(active, frame.stylePatch);
    }
    return active;
  };

  const pushText = (text: string, style: InlineStyle) => {
    if (!text) return;
    const leafProps = buildLeafSpanProps(style);
    const spans = splitLongUnbrokenRuns(text, maxRunChars, leafProps);
    for (const span of spans) {
      output.push({ kind: 'text', span });
    }
  };

  for (const token of tokens) {
    const activeStyle = getActiveStyle();

    switch (token.type) {
      case 'text': {
        const textToken = token as Tokens.Text;
        if (textToken.tokens && textToken.tokens.length > 0) {
          output.push(
            ...convertInlineTokens(textToken.tokens, activeStyle, ctx, maxRunChars)
          );
        } else {
          const decoded = decodeHtmlEntities(textToken.text).replace(/\r?\n/g, ' ');
          pushText(decoded, activeStyle);
        }
        break;
      }

      case 'escape': {
        const escToken = token as Tokens.Escape;
        pushText(escToken.text, activeStyle);
        break;
      }

      case 'strong': {
        const strongToken = token as Tokens.Strong;
        const nextStyle = mergeStyle(activeStyle, { bold: true });
        output.push(...convertInlineTokens(strongToken.tokens, nextStyle, ctx, maxRunChars));
        break;
      }

      case 'em': {
        const emToken = token as Tokens.Em;
        const nextStyle = mergeStyle(activeStyle, { italics: true });
        output.push(...convertInlineTokens(emToken.tokens, nextStyle, ctx, maxRunChars));
        break;
      }

      case 'del': {
        const delToken = token as Tokens.Del;
        const nextStyle = mergeStyle(activeStyle, { decoration: 'lineThrough' });
        output.push(...convertInlineTokens(delToken.tokens, nextStyle, ctx, maxRunChars));
        break;
      }

      case 'codespan': {
        const codeToken = token as Tokens.Codespan;
        const nextStyle = mergeStyle(activeStyle, { isCode: true });
        const normalized = codeToken.text.replace(/\r?\n/g, ' ');
        pushText(normalized, nextStyle);
        break;
      }

      case 'br': {
        pushText('\n', activeStyle);
        break;
      }

      case 'link': {
        const linkToken = token as Tokens.Link;
        const safeHref = sanitizeSafeLink(linkToken.href);
        const nextStyle = safeHref
          ? mergeStyle(activeStyle, {
              link: safeHref,
              color: PDF_COLORS.link,
              decoration: activeStyle.decoration ?? 'underline',
            })
          : activeStyle;
        if (linkToken.tokens && linkToken.tokens.length > 0) {
          output.push(...convertInlineTokens(linkToken.tokens, nextStyle, ctx, maxRunChars));
        } else {
          pushText(decodeHtmlEntities(linkToken.text), nextStyle);
        }
        break;
      }

      case 'image': {
        const imgToken = token as Tokens.Image;
        output.push({
          kind: 'image',
          node: buildImageContentNode(imgToken.href, imgToken.text, ctx, activeStyle.link),
        });
        break;
      }

      case 'html': {
        const htmlToken = token as Tokens.HTML;
        const raw = htmlToken.text;
        const stripped = raw.replace(HTML_COMMENT_RE, '').trim();
        if (!stripped) break;

        if (/^<br\s*\/?>$/i.test(stripped)) {
          pushText('\n', activeStyle);
          break;
        }

        if (/^<img\b/i.test(stripped)) {
          for (const img of parseHtmlImgElements(stripped)) {
            output.push({
              kind: 'image',
              node: buildImageContentNode(img.src, img.alt, ctx, activeStyle.link),
            });
          }
          break;
        }

        const openFrame = parseOpeningHtmlTag(stripped);
        if (openFrame) {
          htmlStack.push(openFrame);
          break;
        }

        const closeTag = parseClosingHtmlTag(stripped);
        if (closeTag) {
          for (let idx = htmlStack.length - 1; idx >= 0; idx--) {
            if (htmlStack[idx].tag === closeTag) {
              htmlStack.splice(idx, 1);
              break;
            }
          }
          break;
        }

        const fallbackText = extractHtmlText(stripped);
        if (fallbackText) {
          pushText(fallbackText, activeStyle);
        }
        break;
      }

      case 'checkbox':
        break;

      default: {
        if ('tokens' in token && Array.isArray(token.tokens)) {
          output.push(...convertInlineTokens(token.tokens, activeStyle, ctx, maxRunChars));
        } else if ('text' in token && typeof token.text === 'string') {
          pushText(decodeHtmlEntities(token.text), activeStyle);
        }
      }
    }
  }

  return output;
}

function buildTextSegmentsAndImages(
  tokens: Token[],
  baseStyle: InlineStyle,
  ctx: BlockContext,
  textNodeFactory: (spans: ContentText[]) => Content
): Content[] {
  const maxRunChars = Math.max(
    10,
    Math.floor(ctx.availableWidth / (baseStyle.baseFontSize * 0.62))
  );
  const items = convertInlineTokens(tokens, baseStyle, ctx, maxRunChars);
  const blocks: Content[] = [];
  let pendingSpans: ContentText[] = [];

  const flushSpans = () => {
    if (pendingSpans.length === 0) return;
    const hasNonWhitespace = pendingSpans.some(
      (s) => typeof s.text === 'string' && s.text.trim().length > 0
    );
    if (hasNonWhitespace) {
      blocks.push(textNodeFactory(pendingSpans));
    }
    pendingSpans = [];
  };

  for (const item of items) {
    if (item.kind === 'text') {
      pendingSpans.push(item.span);
    } else {
      flushSpans();
      blocks.push(item.node);
    }
  }
  flushSpans();

  return blocks;
}

function createHrNode(widthPt: number, margin: [number, number, number, number] = [0, 10, 0, 10]): Content {
  return {
    canvas: [
      {
        type: 'line',
        x1: 0,
        y1: 0,
        x2: Math.max(24, widthPt),
        y2: 0,
        lineWidth: 0.75,
        lineColor: PDF_COLORS.hr,
      },
    ],
    margin,
  };
}

function convertHeadingToken(
  token: Tokens.Heading,
  ctx: BlockContext,
  isFirstInSection: boolean
): Content[] {
  const depth = Math.min(6, Math.max(1, token.depth));
  const typo = HEADING_TYPOGRAPHY[depth];
  const baseStyle: InlineStyle = {
    bold: true,
    color: typo.color,
    fontSize: typo.fontSize,
    baseFontSize: typo.fontSize,
  };

  const plainText = extractPlainTextFromTokens(token.tokens).trim();
  const blocks = buildTextSegmentsAndImages(token.tokens, baseStyle, ctx, (spans) => ({
    text: spans,
    fontSize: typo.fontSize,
    bold: true,
    color: typo.color,
    lineHeight: typo.lineHeight,
    margin: [0, isFirstInSection ? 0 : typo.marginTop, 0, typo.marginBottom],
    ...(!ctx.insideContainer ? { headlineLevel: depth } : {}),
    ...(!ctx.insideContainer && plainText
      ? { outline: true, outlineText: plainText }
      : {}),
  }));

  if (blocks.length > 0 && (depth === 1 || depth === 2)) {
    blocks.push({
      style: 'headingRule',
      canvas: [
        {
          type: 'line',
          x1: 0,
          y1: 0,
          x2: Math.max(24, ctx.availableWidth),
          y2: 0,
          lineWidth: depth === 1 ? 0.85 : 0.6,
          lineColor: depth === 1 ? '#cbd5e1' : '#e2e8f0',
        },
      ],
      margin: [0, 0, 0, depth === 1 ? 8 : 6],
    });
  }

  return blocks;
}

function convertCodeToken(token: Tokens.Code, ctx: BlockContext): Content {
  const codeFontSize = 8.5;
  const innerWidth = Math.max(60, ctx.availableWidth - 22);
  const maxRunChars = Math.max(16, Math.floor(innerWidth / (codeFontSize * 0.62)));

  const normalized = token.text.replace(/\r\n?/g, '\n').replace(/\t/g, '    ');
  const lines = normalized.split('\n');
  const langLabel = token.lang?.trim();

  const body: TableCell[][] = lines.map((line, index) => {
    const lineSpans =
      line.length === 0
        ? [{ text: ' ', font: PDF_MONO_FONT, fontSize: codeFontSize, preserveLeadingSpaces: true }]
        : splitLongUnbrokenRuns(line, maxRunChars, {
            font: PDF_MONO_FONT,
            fontSize: codeFontSize,
            lineHeight: 1.35,
            color: PDF_COLORS.heading,
            preserveLeadingSpaces: true,
          });

    const lineNode: ContentText = {
      text: lineSpans,
      font: PDF_MONO_FONT,
      fontSize: codeFontSize,
      lineHeight: 1.35,
      preserveLeadingSpaces: true,
    };

    if (index === 0 && langLabel) {
      return [
        {
          stack: [
            {
              text: langLabel,
              font: PDF_MONO_FONT,
              fontSize: 7.5,
              bold: true,
              color: PDF_COLORS.textMuted,
              margin: [0, 0, 0, 3],
            },
            lineNode,
          ],
        },
      ];
    }

    return [lineNode];
  });

  return {
    table: {
      widths: ['*'],
      dontBreakRows: true,
      body,
    },
    layout: CODE_BLOCK_LAYOUT,
    margin: [0, 4, 0, 9],
  };
}

function convertBlockquoteToken(token: Tokens.Blockquote, ctx: BlockContext): Content | null {
  const innerCtx: BlockContext = {
    availableWidth: Math.max(80, ctx.availableWidth - 24),
    listDepth: ctx.listDepth,
    insideContainer: true,
    resolvedImages: ctx.resolvedImages,
  };

  const innerBlocks = convertBlockTokens(token.tokens, innerCtx, true);
  if (innerBlocks.length === 0) return null;

  const body: TableCell[][] = innerBlocks.map((block, index) => {
    const isLast = index === innerBlocks.length - 1;
    if (typeof block === 'object' && block !== null && !Array.isArray(block)) {
      const existingMargin =
        'margin' in block && block.margin ? block.margin : [0, 0, 0, 5];
      return [
        {
          ...block,
          margin: isLast ? [0, 0, 0, 0] : existingMargin,
        } as TableCell,
      ];
    }
    return [block as TableCell];
  });

  return {
    table: {
      widths: ['*'],
      body,
    },
    layout: BLOCKQUOTE_LAYOUT,
    margin: [0, 4, 0, 9],
  };
}

function computeTableColumnWidths(
  token: Tokens.Table
): { percentages: string[]; pixelWidthsPt: number[]; fontSize: number } {
  const colCount = Math.max(1, token.header.length);
  const fontSize = colCount >= 8 ? 8.5 : colCount >= 6 ? 9 : 9.5;
  const weights = new Array<number>(colCount).fill(8);

  const inspectCell = (cell: Tokens.TableCell, colIdx: number) => {
    const plain = extractPlainTextFromTokens(cell.tokens).trim();
    const score = Math.max(4, Math.min(48, plain.length));
    weights[colIdx] = Math.max(weights[colIdx], score);
  };

  token.header.forEach((cell, idx) => inspectCell(cell, idx));
  token.rows.forEach((row) => {
    row.forEach((cell, idx) => {
      if (idx < colCount) inspectCell(cell, idx);
    });
  });

  // Use square-root dampening so wide text columns get more room without crushing short columns
  const damped = weights.map((w) => Math.sqrt(w));
  const totalWeight = damped.reduce((sum, w) => sum + w, 0) || colCount;
  const minPct = Math.min(14, Math.floor(80 / colCount));

  const rawPcts = damped.map((w) => Math.max(minPct, (w / totalWeight) * 100));
  const sumPct = rawPcts.reduce((sum, p) => sum + p, 0);
  const normalizedPcts = rawPcts.map((p) => (p / sumPct) * 100);

  return {
    percentages: normalizedPcts.map((p) => `${p.toFixed(2)}%`),
    pixelWidthsPt: normalizedPcts,
    fontSize,
  };
}

function convertTableToken(token: Tokens.Table, ctx: BlockContext): Content | null {
  const colCount = token.header.length;
  if (colCount === 0) return null;

  const { percentages, pixelWidthsPt, fontSize } = computeTableColumnWidths(token);

  const buildCell = (
    cell: Tokens.TableCell,
    isHeader: boolean,
    colIdx: number
  ): TableCell => {
    const colWidthPt = Math.max(
      24,
      (ctx.availableWidth * pixelWidthsPt[colIdx]) / 100 - 13
    );
    const cellCtx: BlockContext = {
      availableWidth: colWidthPt,
      listDepth: ctx.listDepth,
      insideContainer: true,
      resolvedImages: ctx.resolvedImages,
    };
    const align = cell.align ?? token.align[colIdx] ?? 'left';
    const baseStyle: InlineStyle = {
      bold: isHeader,
      color: isHeader ? PDF_COLORS.heading : PDF_COLORS.textPrimary,
      fontSize,
      baseFontSize: fontSize,
    };

    const blocks = buildTextSegmentsAndImages(cell.tokens, baseStyle, cellCtx, (spans) => ({
      text: spans,
      fontSize,
      bold: isHeader || undefined,
      color: isHeader ? PDF_COLORS.heading : PDF_COLORS.textPrimary,
      alignment: align,
      lineHeight: 1.35,
    }));

    if (blocks.length === 0) {
      return { text: '', alignment: align };
    }
    if (blocks.length === 1) {
      const single = blocks[0];
      if (typeof single === 'object' && single !== null && !Array.isArray(single)) {
        return { ...single, margin: [0, 0, 0, 0] } as TableCell;
      }
      return single as TableCell;
    }

    return {
      stack: blocks,
      alignment: align,
    };
  };

  const body: TableCell[][] = [];
  body.push(token.header.map((cell, colIdx) => buildCell(cell, true, colIdx)));

  for (const row of token.rows) {
    const rowCells: TableCell[] = [];
    for (let colIdx = 0; colIdx < colCount; colIdx++) {
      const cell = row[colIdx];
      if (cell) {
        rowCells.push(buildCell(cell, false, colIdx));
      } else {
        rowCells.push({ text: '' });
      }
    }
    body.push(rowCells);
  }

  const tableContent: ContentTable = {
    table: {
      headerRows: 1,
      dontBreakRows: true,
      widths: percentages,
      body,
    },
    layout: MARKDOWN_TABLE_LAYOUT,
    margin: [0, 4, 0, 9],
  };

  return tableContent;
}

function attachCheckboxToFirstText(
  blocks: Content[],
  checked: boolean
): Content[] {
  const checkboxSpan: ContentText = {
    text: checked ? '☑ ' : '☐ ',
    font: PDF_BODY_FONT,
    color: checked ? PDF_COLORS.taskChecked : PDF_COLORS.quoteText,
    bold: false,
  };

  if (blocks.length === 0) {
    return [{ text: [checkboxSpan] }];
  }

  const first = blocks[0];
  if (
    typeof first === 'object' &&
    first !== null &&
    !Array.isArray(first) &&
    'text' in first
  ) {
    const textObj = first as ContentText;
    const existing = Array.isArray(textObj.text) ? textObj.text : [textObj.text];
    const updated: ContentText = {
      ...textObj,
      text: [checkboxSpan, ...existing],
    };
    return [updated, ...blocks.slice(1)];
  }

  return [{ text: [checkboxSpan] }, ...blocks];
}

function convertListItem(
  item: Tokens.ListItem,
  ctx: BlockContext
): OrderedListElement | UnorderedListElement {
  const itemCtx: BlockContext = {
    availableWidth: Math.max(60, ctx.availableWidth - 20),
    listDepth: ctx.listDepth + 1,
    insideContainer: ctx.insideContainer,
    resolvedImages: ctx.resolvedImages,
  };

  const rawTokens = item.task
    ? item.tokens.filter((t) => t.type !== 'checkbox')
    : item.tokens;

  let itemBlocks: Content[] = [];
  let inlineBuffer: Token[] = [];

  const flushInlineBuffer = () => {
    if (inlineBuffer.length === 0) return;
    const baseStyle: InlineStyle = {
      color: PDF_COLORS.textPrimary,
      baseFontSize: PDF_BODY_FONT_SIZE,
    };
    const segments = buildTextSegmentsAndImages(
      inlineBuffer,
      baseStyle,
      itemCtx,
      (spans) => ({
        text: spans,
        lineHeight: 1.38,
        margin: [0, 0, 0, item.loose ? 4 : 1],
      })
    );
    itemBlocks.push(...segments);
    inlineBuffer = [];
  };

  for (const child of rawTokens) {
    if (child.type === 'text') {
      const textChild = child as Tokens.Text;
      if (textChild.tokens && textChild.tokens.length > 0) {
        inlineBuffer.push(...textChild.tokens);
      } else {
        inlineBuffer.push(textChild);
      }
    } else if (
      child.type === 'strong' ||
      child.type === 'em' ||
      child.type === 'del' ||
      child.type === 'codespan' ||
      child.type === 'link' ||
      child.type === 'image' ||
      child.type === 'escape' ||
      child.type === 'br' ||
      (child.type === 'html' && !(child as Tokens.HTML).block)
    ) {
      inlineBuffer.push(child);
    } else {
      flushInlineBuffer();
      const converted = convertBlockTokens([child], itemCtx, true);
      itemBlocks.push(...converted);
    }
  }
  flushInlineBuffer();

  if (item.task) {
    itemBlocks = attachCheckboxToFirstText(itemBlocks, Boolean(item.checked));
  }

  if (itemBlocks.length === 0) {
    return {
      text: ' ',
      margin: [0, 0, 0, 2],
      ...(item.task ? { listType: 'none' as const } : {}),
    };
  }

  if (itemBlocks.length === 1) {
    const only = itemBlocks[0];
    if (
      typeof only === 'object' &&
      only !== null &&
      !Array.isArray(only) &&
      'text' in only
    ) {
      return {
        ...(only as ContentText),
        margin: [0, 0, 0, item.loose ? 4 : 2],
        ...(item.task ? { listType: 'none' as const } : {}),
      };
    }
  }

  return {
    stack: itemBlocks,
    margin: [0, 0, 0, item.loose ? 4 : 2],
    ...(item.task ? { listType: 'none' as const } : {}),
  };
}

function convertListToken(token: Tokens.List, ctx: BlockContext): Content {
  const margin: [number, number, number, number] =
    ctx.listDepth === 0 ? [0, 2, 0, 8] : [0, 2, 0, 2];

  const items = token.items.map((item) => convertListItem(item, ctx));

  if (token.ordered) {
    const olNode: ContentOrderedList = {
      ol: items as OrderedListElement[],
      type: 'decimal',
      ...(typeof token.start === 'number' && token.start !== 1
        ? { start: token.start }
        : {}),
      margin,
    };
    return olNode;
  }

  const bulletType =
    ctx.listDepth % 3 === 0 ? 'disc' : ctx.listDepth % 3 === 1 ? 'circle' : 'square';

  const ulNode: ContentUnorderedList = {
    ul: items as UnorderedListElement[],
    type: bulletType,
    margin,
  };
  return ulNode;
}

function convertHtmlBlockToken(token: Tokens.HTML, ctx: BlockContext): Content[] {
  const withoutComments = token.text.replace(HTML_COMMENT_RE, '').trim();
  if (!withoutComments) return [];

  if (/^<hr\s*\/?>$/i.test(withoutComments)) {
    return [createHrNode(ctx.availableWidth)];
  }

  if (/<img\b/i.test(withoutComments)) {
    const imgs = parseHtmlImgElements(withoutComments);
    const nodes: Content[] = [];
    for (const img of imgs) {
      nodes.push(buildImageContentNode(img.src, img.alt, ctx));
    }
    const textRemainder = extractHtmlText(withoutComments.replace(/<img\b[^>]*>/gi, ''));
    if (textRemainder) {
      nodes.push({
        text: textRemainder,
        lineHeight: 1.4,
        margin: [0, 0, 0, 7],
      });
    }
    return nodes;
  }

  const text = extractHtmlText(withoutComments);
  if (!text) return [];

  return [
    {
      text,
      lineHeight: 1.4,
      margin: [0, 0, 0, 7],
    },
  ];
}

function convertBlockTokens(
  tokens: Token[],
  ctx: BlockContext,
  allowFirstTopMargin: boolean
): Content[] {
  const blocks: Content[] = [];

  for (const token of tokens) {
    const isFirstInSection = !allowFirstTopMargin && blocks.length === 0;

    switch (token.type) {
      case 'space':
      case 'def':
        break;

      case 'heading': {
        blocks.push(
          ...convertHeadingToken(token as Tokens.Heading, ctx, isFirstInSection)
        );
        break;
      }

      case 'paragraph': {
        const paraToken = token as Tokens.Paragraph;
        const baseStyle: InlineStyle = {
          color: PDF_COLORS.textPrimary,
          baseFontSize: PDF_BODY_FONT_SIZE,
        };
        const segs = buildTextSegmentsAndImages(
          paraToken.tokens,
          baseStyle,
          ctx,
          (spans) => ({
            text: spans,
            lineHeight: 1.4,
            margin: [0, 0, 0, 7],
          })
        );
        blocks.push(...segs);
        break;
      }

      case 'text': {
        const textToken = token as Tokens.Text;
        const baseStyle: InlineStyle = {
          color: PDF_COLORS.textPrimary,
          baseFontSize: PDF_BODY_FONT_SIZE,
        };
        const inlineSource =
          textToken.tokens && textToken.tokens.length > 0 ? textToken.tokens : [textToken];
        const segs = buildTextSegmentsAndImages(
          inlineSource,
          baseStyle,
          ctx,
          (spans) => ({
            text: spans,
            lineHeight: 1.4,
            margin: [0, 0, 0, 7],
          })
        );
        blocks.push(...segs);
        break;
      }

      case 'code': {
        blocks.push(convertCodeToken(token as Tokens.Code, ctx));
        break;
      }

      case 'blockquote': {
        const bqNode = convertBlockquoteToken(token as Tokens.Blockquote, ctx);
        if (bqNode) blocks.push(bqNode);
        break;
      }

      case 'list': {
        blocks.push(convertListToken(token as Tokens.List, ctx));
        break;
      }

      case 'table': {
        const tableNode = convertTableToken(token as Tokens.Table, ctx);
        if (tableNode) blocks.push(tableNode);
        break;
      }

      case 'hr': {
        blocks.push(createHrNode(ctx.availableWidth));
        break;
      }

      case 'html': {
        blocks.push(...convertHtmlBlockToken(token as Tokens.HTML, ctx));
        break;
      }

      default: {
        if ('tokens' in token && Array.isArray(token.tokens)) {
          blocks.push(
            ...convertBlockTokens(token.tokens, ctx, allowFirstTopMargin || blocks.length > 0)
          );
        } else if ('text' in token && typeof token.text === 'string') {
          const fallback = decodeHtmlEntities(token.text).trim();
          if (fallback) {
            blocks.push({
              text: fallback,
              lineHeight: 1.4,
              margin: [0, 0, 0, 7],
            });
          }
        }
      }
    }
  }

  return blocks;
}

export function createFileSectionBanner(filename: string): Content {
  return {
    table: {
      widths: ['*'],
      dontBreakRows: true,
      body: [
        [
          {
            text: filename,
            font: PDF_BODY_FONT,
            fontSize: 10.5,
            bold: true,
            color: PDF_COLORS.heading,
            outline: true,
            outlineText: filename,
          },
        ],
      ],
    },
    layout: FILE_BANNER_LAYOUT,
    margin: [0, 0, 0, 10],
  };
}

export function convertMarkdownTokensToPdfContent(
  tokens: TokensList,
  resolvedImages: ResolvedImageMap,
  options?: {
    filename?: string;
    includeFilenameHeading?: boolean;
    startOnNewPage?: boolean;
  }
): Content[] {
  const ctx: BlockContext = {
    availableWidth: PDF_INNER_WIDTH_PT,
    listDepth: 0,
    insideContainer: false,
    resolvedImages,
  };

  const blocks: Content[] = [];

  if (options?.includeFilenameHeading && options.filename) {
    blocks.push(createFileSectionBanner(options.filename));
  }

  const bodyBlocks = convertBlockTokens(
    tokens,
    ctx,
    Boolean(options?.includeFilenameHeading)
  );
  blocks.push(...bodyBlocks);

  if (blocks.length === 0) {
    return [];
  }

  if (options?.startOnNewPage) {
    const first = blocks[0];
    if (typeof first === 'object' && first !== null && !Array.isArray(first)) {
      (first as { pageBreak?: 'before' }).pageBreak = 'before';
    } else {
      blocks.unshift({ text: '', pageBreak: 'before' });
    }
  }

  return blocks;
}
