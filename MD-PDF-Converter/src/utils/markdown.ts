import DOMPurify from 'dompurify';
import { Marked, type TokensList } from 'marked';
import type { MarkdownFileItem } from '../types';

const MARKDOWN_EXTENSION_RE = /\.(md|markdown)$/i;
const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpe?g|gif|webp|bmp|avif);/i;

const markdownParser = new Marked({
  gfm: true,
  breaks: false,
});

const sanitizer = DOMPurify(window);

sanitizer.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A') {
    const href = node.getAttribute('href') ?? '';
    if (/^\s*data:/i.test(href)) {
      node.removeAttribute('href');
    } else if (href) {
      node.setAttribute('rel', 'noopener noreferrer');
      node.setAttribute('target', '_blank');
    }
  }

  if (node.tagName === 'IMG') {
    const src = (node.getAttribute('src') ?? '').trim();
    if (/^data:/i.test(src) && !SAFE_DATA_IMAGE_RE.test(src)) {
      node.removeAttribute('src');
    }
  }

  if (node.tagName === 'INPUT') {
    const inputType = (node.getAttribute('type') ?? '').toLowerCase();
    if (inputType !== 'checkbox') {
      node.remove();
      return;
    }
    node.setAttribute('disabled', '');
  }
});

export function isMarkdownFile(file: File): boolean {
  return MARKDOWN_EXTENSION_RE.test(file.name);
}

export async function readMarkdownFile(file: File): Promise<MarkdownFileItem> {
  if (!isMarkdownFile(file)) {
    throw new Error(`"${file.name}" is not a .md or .markdown file.`);
  }

  const content = await file.text();
  if (content.includes('\u0000')) {
    throw new Error(`"${file.name}" appears to contain binary data rather than plain Markdown text.`);
  }

  return {
    id: crypto.randomUUID(),
    name: file.name,
    size: file.size,
    content,
    isEmpty: content.trim().length === 0,
  };
}

export function renderSafeMarkdownHtml(markdown: string): string {
  const rawHtml = markdownParser.parse(markdown, { async: false });
  if (typeof rawHtml !== 'string') {
    throw new Error('Markdown parser returned unexpected asynchronous output.');
  }

  return sanitizer.sanitize(rawHtml, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: [
      'style',
      'form',
      'textarea',
      'select',
      'button',
      'iframe',
      'object',
      'embed',
      'script',
      'svg',
      'math',
    ],
    FORBID_ATTR: ['style'],
  });
}

let htmlEntityTextarea: HTMLTextAreaElement | null = null;

export function decodeHtmlEntities(text: string): string {
  if (!text.includes('&')) return text;
  if (!htmlEntityTextarea) {
    htmlEntityTextarea = document.createElement('textarea');
  }
  htmlEntityTextarea.innerHTML = text;
  return htmlEntityTextarea.value;
}

export function tokenizeMarkdown(markdown: string): TokensList {
  return markdownParser.lexer(markdown);
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

export function normalizePdfFilename(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\.+$/, '');

  if (!cleaned) {
    return 'merged-markdown.pdf';
  }

  return /\.pdf$/i.test(cleaned) ? cleaned : `${cleaned}.pdf`;
}
