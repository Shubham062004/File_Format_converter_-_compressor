import { FileText, X } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import type { MarkdownFileItem } from '../types';
import { formatBytes, renderSafeMarkdownHtml } from '../utils/markdown';

interface MarkdownPreviewModalProps {
  files: MarkdownFileItem[];
  activeFileId: string | null;
  onSelectFile: (id: string) => void;
  onClose: () => void;
}

export function MarkdownPreviewModal({
  files,
  activeFileId,
  onSelectFile,
  onClose,
}: MarkdownPreviewModalProps) {
  const activeFile = useMemo(
    () => files.find((item) => item.id === activeFileId) ?? null,
    [files, activeFileId]
  );

  const renderedHtml = useMemo(() => {
    if (!activeFile || activeFile.isEmpty) return '';
    return renderSafeMarkdownHtml(activeFile.content);
  }, [activeFile]);

  useEffect(() => {
    if (!activeFile) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [activeFile, onClose]);

  if (!activeFile) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)' }}
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="preview-dialog-title"
        data-testid="markdown-preview-dialog"
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl"
        style={{
          backgroundColor: 'var(--theme-surface)',
          border: '1px solid var(--theme-border-strong)',
          boxShadow: 'var(--theme-shadow-lg)',
        }}
      >
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 sm:px-5"
          style={{
            backgroundColor: 'var(--theme-bg-secondary)',
            borderColor: 'var(--theme-border)',
          }}
        >
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <FileText
              className="h-4 w-4 shrink-0"
              style={{ color: 'var(--theme-accent)' }}
            />
            <div className="min-w-0 flex-1">
              <h2
                id="preview-dialog-title"
                className="truncate text-sm font-semibold"
                style={{ color: 'var(--theme-text-primary)' }}
              >
                Markdown Preview · {activeFile.name}
              </h2>
              <p
                className="text-xs"
                style={{ color: 'var(--theme-text-secondary)' }}
              >
                {formatBytes(activeFile.size)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {files.length > 1 && (
              <select
                aria-label="Preview file"
                value={activeFile.id}
                onChange={(event) => onSelectFile(event.target.value)}
                className="theme-input h-8 max-w-48 rounded-md px-2.5 text-xs font-medium"
              >
                {files.map((item, idx) => (
                  <option key={item.id} value={item.id}>
                    {idx + 1}. {item.name}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="theme-btn-subtle theme-focus flex h-8 w-8 items-center justify-center rounded-md"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div
          className="flex-1 overflow-y-auto px-5 py-5 sm:px-6"
          style={{ backgroundColor: 'var(--theme-preview-bg)' }}
        >
          {activeFile.isEmpty ? (
            <div
              className="rounded-lg border border-dashed px-4 py-10 text-center text-sm"
              style={{
                backgroundColor: 'var(--theme-bg-secondary)',
                borderColor: 'var(--theme-border-strong)',
                color: 'var(--theme-text-secondary)',
              }}
            >
              This Markdown file is empty.
            </div>
          ) : (
            <article
              data-testid="markdown-preview-content"
              className="md-preview"
              dangerouslySetInnerHTML={{ __html: renderedHtml }}
            />
          )}
        </div>

        <div
          className="flex items-center justify-between border-t px-4 py-2.5 sm:px-5"
          style={{
            backgroundColor: 'var(--theme-bg-secondary)',
            borderColor: 'var(--theme-border)',
          }}
        >
          <p className="text-xs" style={{ color: 'var(--theme-text-muted)' }}>
            UI preview adapts to your selected theme · Exported PDF keeps print layout
          </p>
          <button
            type="button"
            onClick={onClose}
            className="theme-btn-secondary theme-focus rounded-md px-3 py-1.5 text-xs font-medium"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
