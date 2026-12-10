import { AlertCircle, CheckCircle2, Download, FileDown, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { FileDropzone } from './components/FileDropzone';
import { MarkdownPreviewModal } from './components/MarkdownPreviewModal';
import { SortableFileList } from './components/SortableFileList';
import { ThemeSelector } from './components/ThemeSelector';
import {
  applyThemeToDocument,
  loadSavedThemeSelection,
  saveThemeSelection,
} from './themes/themeManager';
import type { ThemeSelection } from './themes/types';
import type { ConversionProgress, GeneratedPdf, MarkdownFileItem } from './types';
import { formatBytes, normalizePdfFilename, readMarkdownFile } from './utils/markdown';
import { generateCombinedPdf } from './utils/pdfGenerator';

const INITIAL_PROGRESS: ConversionProgress = {
  phase: 'idle',
  currentFile: 0,
  totalFiles: 0,
  label: '',
};

function computeProgressPercent(progress: ConversionProgress): number {
  if (progress.phase === 'idle' || progress.phase === 'error') return 0;
  if (progress.phase === 'preparing') return 10;
  if (progress.phase === 'done') return 100;
  if (progress.totalFiles <= 0) return 15;
  return Math.min(95, Math.round((progress.currentFile / progress.totalFiles) * 85) + 10);
}

export default function App() {
  const [themeSelection, setThemeSelection] = useState<ThemeSelection>(() =>
    loadSavedThemeSelection()
  );
  const [files, setFiles] = useState<MarkdownFileItem[]>([]);
  const [previewFileId, setPreviewFileId] = useState<string | null>(null);
  const [outputFilename, setOutputFilename] = useState('combined-markdown.pdf');
  const [includeFilenameHeading, setIncludeFilenameHeading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [progress, setProgress] = useState<ConversionProgress>(INITIAL_PROGRESS);
  const [generatedPdf, setGeneratedPdf] = useState<GeneratedPdf | null>(null);

  const isConverting =
    progress.phase === 'preparing' || progress.phase === 'rendering';

  useEffect(() => {
    applyThemeToDocument(themeSelection);
    saveThemeSelection(themeSelection);
  }, [themeSelection]);

  useEffect(() => {
    return () => {
      if (generatedPdf?.blobUrl) {
        URL.revokeObjectURL(generatedPdf.blobUrl);
      }
    };
  }, [generatedPdf]);

  const handleThemeChange = (next: ThemeSelection) => {
    setThemeSelection(next);
    applyThemeToDocument(next);
    saveThemeSelection(next);
  };

  const invalidateGeneratedPdf = () => {
    setGeneratedPdf(null);
    setProgress(INITIAL_PROGRESS);
  };

  const handleFilesSelected = async (selectedFiles: File[]) => {
    setErrorMessage(null);

    const loaded: MarkdownFileItem[] = [];
    const errors: string[] = [];

    for (const rawFile of selectedFiles) {
      try {
        const item = await readMarkdownFile(rawFile);
        loaded.push(item);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : `Failed to read "${rawFile.name}".`;
        errors.push(message);
      }
    }

    if (loaded.length > 0) {
      setFiles((prev) => [...prev, ...loaded]);
      invalidateGeneratedPdf();
    }

    if (errors.length > 0) {
      setErrorMessage(errors.join(' '));
    }
  };

  const handleReorder = (nextFiles: MarkdownFileItem[]) => {
    setFiles(nextFiles);
    invalidateGeneratedPdf();
  };

  const handleRemove = (id: string) => {
    setFiles((prev) => prev.filter((item) => item.id !== id));
    if (previewFileId === id) {
      setPreviewFileId(null);
    }
    setErrorMessage(null);
    invalidateGeneratedPdf();
  };

  const handleClearAll = () => {
    setFiles([]);
    setPreviewFileId(null);
    setErrorMessage(null);
    invalidateGeneratedPdf();
  };

  const handleConvert = async () => {
    if (isConverting || files.length === 0) return;

    setErrorMessage(null);
    invalidateGeneratedPdf();

    try {
      const result = await generateCombinedPdf(
        files,
        outputFilename,
        setProgress,
        { includeFilenameHeading }
      );
      const blobUrl = URL.createObjectURL(result.blob);
      setGeneratedPdf({
        blobUrl,
        filename: result.filename,
        pageCount: result.pageCount,
        sizeBytes: result.blob.size,
        skippedEmptyCount: result.skippedEmptyCount,
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'An unexpected error occurred while generating the PDF.';
      setProgress({
        phase: 'error',
        currentFile: 0,
        totalFiles: 0,
        label: 'Conversion failed.',
      });
      setErrorMessage(message);
    }
  };

  const downloadFilename = normalizePdfFilename(outputFilename);
  const progressPercent = computeProgressPercent(progress);
  const hasEmptyOnly = files.length > 0 && files.every((item) => item.isEmpty);

  return (
    <div
      className="min-h-screen transition-colors duration-150"
      style={{
        backgroundColor: 'var(--theme-bg-primary)',
        color: 'var(--theme-text-primary)',
      }}
    >
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-8 sm:px-6 sm:py-12">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1
              className="text-2xl font-bold tracking-tight sm:text-3xl"
              style={{ color: 'var(--theme-text-primary)' }}
            >
              Markdown to PDF
            </h1>
            <p
              className="mt-1 text-sm"
              style={{ color: 'var(--theme-text-secondary)' }}
            >
              Combine multiple Markdown files into a single PDF locally in your browser.
            </p>
          </div>

          <ThemeSelector
            selection={themeSelection}
            onChange={handleThemeChange}
          />
        </header>

        <FileDropzone disabled={isConverting} onFilesSelected={handleFilesSelected} />

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border px-4 py-3 text-sm"
            style={{
              backgroundColor: 'var(--theme-danger-bg)',
              borderColor: 'var(--theme-danger-border)',
              color: 'var(--theme-danger-text)',
            }}
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p className="flex-1">{errorMessage}</p>
          </div>
        )}

        {files.length > 0 && (
          <>
            <SortableFileList
              files={files}
              disabled={isConverting}
              onReorder={handleReorder}
              onPreview={setPreviewFileId}
              onRemove={handleRemove}
              onClearAll={handleClearAll}
            />

            <section
              className="rounded-xl border p-4 sm:p-5"
              style={{
                backgroundColor: 'var(--theme-surface)',
                borderColor: 'var(--theme-border)',
                boxShadow: 'var(--theme-shadow-sm)',
              }}
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label
                    htmlFor="output-filename"
                    className="block text-sm font-medium"
                    style={{ color: 'var(--theme-text-secondary)' }}
                  >
                    Output PDF filename
                  </label>
                  <input
                    id="output-filename"
                    type="text"
                    value={outputFilename}
                    disabled={isConverting}
                    onChange={(event) => setOutputFilename(event.target.value)}
                    placeholder="combined-markdown.pdf"
                    className="theme-input mt-1.5 block w-full rounded-lg px-3 py-2 text-sm"
                  />
                </div>

                <button
                  type="button"
                  disabled={isConverting || hasEmptyOnly}
                  onClick={handleConvert}
                  className="theme-btn-primary theme-focus inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg px-5 text-sm font-medium disabled:cursor-not-allowed"
                >
                  {isConverting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Converting...
                    </>
                  ) : (
                    <>
                      <FileDown className="h-4 w-4" />
                      Convert to PDF
                    </>
                  )}
                </button>
              </div>

              <label
                htmlFor="include-filename-heading"
                className="mt-3 inline-flex cursor-pointer items-center gap-2 text-xs select-none"
                style={{ color: 'var(--theme-text-secondary)' }}
              >
                <input
                  id="include-filename-heading"
                  type="checkbox"
                  checked={includeFilenameHeading}
                  disabled={isConverting}
                  onChange={(event) => {
                    setIncludeFilenameHeading(event.target.checked);
                    invalidateGeneratedPdf();
                  }}
                  className="h-3.5 w-3.5 rounded accent-[var(--theme-accent)]"
                />
                <span>Include source filename as a section heading</span>
              </label>

              {hasEmptyOnly && (
                <p
                  className="mt-3 text-xs font-medium"
                  style={{ color: 'var(--theme-warning-text)' }}
                >
                  All selected files are empty. Add a non-empty Markdown file to convert.
                </p>
              )}

              {(isConverting || progress.phase === 'done') && (
                <div
                  className="mt-4 border-t pt-4"
                  style={{ borderColor: 'var(--theme-border)' }}
                  aria-live="polite"
                >
                  <div
                    className="mb-1.5 flex items-center justify-between text-xs font-medium"
                    style={{ color: 'var(--theme-text-secondary)' }}
                  >
                    <span>{progress.label}</span>
                    <span className="tabular-nums">{progressPercent}%</span>
                  </div>
                  <div
                    className="h-2 w-full overflow-hidden rounded-full"
                    style={{ backgroundColor: 'var(--theme-bg-secondary)' }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-200"
                      style={{
                        width: `${progressPercent}%`,
                        backgroundColor:
                          progress.phase === 'done'
                            ? 'var(--theme-success-button-bg)'
                            : 'var(--theme-accent)',
                      }}
                    />
                  </div>
                </div>
              )}

              {generatedPdf && (
                <div
                  className="mt-4 flex flex-col gap-3 rounded-lg border p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  style={{
                    backgroundColor: 'var(--theme-success-bg)',
                    borderColor: 'var(--theme-success-border)',
                    color: 'var(--theme-success-text)',
                  }}
                >
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    <div className="text-sm">
                      <p className="font-medium">{downloadFilename}</p>
                      <p className="text-xs opacity-90">
                        {generatedPdf.pageCount}{' '}
                        {generatedPdf.pageCount === 1 ? 'page' : 'pages'} ·{' '}
                        {formatBytes(generatedPdf.sizeBytes)}
                        {generatedPdf.skippedEmptyCount > 0 &&
                          ` · Skipped ${generatedPdf.skippedEmptyCount} empty ${
                            generatedPdf.skippedEmptyCount === 1 ? 'file' : 'files'
                          }`}
                      </p>
                    </div>
                  </div>

                  <a
                    href={generatedPdf.blobUrl}
                    download={downloadFilename}
                    className="theme-btn-success theme-focus inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg px-4 text-sm font-medium"
                  >
                    <Download className="h-4 w-4" />
                    Download PDF
                  </a>
                </div>
              )}
            </section>
          </>
        )}
      </main>

      <MarkdownPreviewModal
        files={files}
        activeFileId={previewFileId}
        onSelectFile={setPreviewFileId}
        onClose={() => setPreviewFileId(null)}
      />
    </div>
  );
}
