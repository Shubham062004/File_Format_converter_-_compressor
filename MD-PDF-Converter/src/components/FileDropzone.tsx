import { Upload } from 'lucide-react';
import { useRef, useState, type ChangeEvent, type DragEvent, type KeyboardEvent } from 'react';

interface FileDropzoneProps {
  disabled: boolean;
  onFilesSelected: (files: File[]) => void;
}

export function FileDropzone({ disabled, onFilesSelected }: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const openFilePicker = () => {
    if (disabled) return;
    inputRef.current?.click();
  };

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const fileList = event.target.files;
    if (fileList && fileList.length > 0) {
      onFilesSelected(Array.from(fileList));
    }
    event.target.value = '';
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!disabled && event.dataTransfer.types.includes('Files')) {
      setIsDraggingOver(true);
    }
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
      return;
    }
    setIsDraggingOver(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDraggingOver(false);
    if (disabled) return;

    const droppedFiles = Array.from(event.dataTransfer.files);
    if (droppedFiles.length > 0) {
      onFilesSelected(droppedFiles);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openFilePicker();
    }
  };

  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-label="Upload Markdown files"
      aria-disabled={disabled}
      onClick={openFilePicker}
      onKeyDown={handleKeyDown}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      style={
        disabled
          ? {
              backgroundColor: 'var(--theme-bg-secondary)',
              borderColor: 'var(--theme-border)',
              color: 'var(--theme-text-muted)',
            }
          : isDraggingOver
            ? {
                backgroundColor: 'var(--theme-accent-soft)',
                borderColor: 'var(--theme-accent)',
                color: 'var(--theme-accent-soft-text)',
              }
            : undefined
      }
      className={`theme-focus flex min-h-48 w-full flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center ${
        disabled
          ? 'cursor-not-allowed'
          : isDraggingOver
            ? 'cursor-pointer'
            : 'theme-dropzone cursor-pointer'
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".md,.markdown,text/markdown"
        disabled={disabled}
        onChange={handleInputChange}
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
      />

      <div
        className="mb-3 flex h-12 w-12 items-center justify-center rounded-full transition-colors"
        style={
          isDraggingOver
            ? {
                backgroundColor: 'var(--theme-accent)',
                color: 'var(--theme-accent-text)',
              }
            : {
                backgroundColor: 'var(--theme-surface-elevated)',
                color: 'var(--theme-text-primary)',
              }
        }
      >
        <Upload className="h-5 w-5" />
      </div>

      <p
        className="text-base font-medium"
        style={{
          color: isDraggingOver
            ? 'var(--theme-accent-soft-text)'
            : 'var(--theme-text-primary)',
        }}
      >
        {isDraggingOver ? 'Drop Markdown files here' : 'Drag and drop Markdown files here'}
      </p>
      <p
        className="mt-1 text-sm"
        style={{
          color: isDraggingOver
            ? 'var(--theme-accent-soft-text)'
            : 'var(--theme-text-secondary)',
        }}
      >
        or{' '}
        <span
          className="font-medium underline underline-offset-2"
          style={{ color: 'var(--theme-accent)' }}
        >
          browse from your device
        </span>
      </p>
      <p className="mt-3 text-xs" style={{ color: 'var(--theme-text-muted)' }}>
        Accepts multiple .md files · Processed 100% locally in your browser
      </p>
    </div>
  );
}
