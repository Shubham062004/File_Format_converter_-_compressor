import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Eye, FileText, GripVertical, Trash2, X } from 'lucide-react';
import type { MarkdownFileItem } from '../types';
import { formatBytes } from '../utils/markdown';

interface SortableFileListProps {
  files: MarkdownFileItem[];
  disabled: boolean;
  onReorder: (nextFiles: MarkdownFileItem[]) => void;
  onPreview: (id: string) => void;
  onRemove: (id: string) => void;
  onClearAll: () => void;
}

interface SortableFileRowProps {
  file: MarkdownFileItem;
  index: number;
  disabled: boolean;
  onPreview: (id: string) => void;
  onRemove: (id: string) => void;
}

function SortableFileRow({
  file,
  index,
  disabled,
  onPreview,
  onRemove,
}: SortableFileRowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: file.id, disabled });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    backgroundColor: isDragging
      ? 'var(--theme-accent-soft)'
      : 'var(--theme-surface)',
    borderColor: isDragging
      ? 'var(--theme-accent)'
      : 'var(--theme-border)',
    boxShadow: isDragging ? 'var(--theme-shadow-lg)' : undefined,
  };

  return (
    <li
      ref={setNodeRef}
      style={style}
      data-testid="file-row"
      data-file-name={file.name}
      className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 ${
        isDragging ? 'z-10' : ''
      }`}
    >
      <button
        type="button"
        disabled={disabled}
        aria-label={`Drag to reorder ${file.name}`}
        {...attributes}
        {...listeners}
        className={`theme-btn-subtle theme-focus flex h-8 w-8 shrink-0 items-center justify-center rounded ${
          disabled
            ? 'cursor-not-allowed opacity-50'
            : 'cursor-grab active:cursor-grabbing touch-none'
        }`}
      >
        <GripVertical className="h-4 w-4" />
      </button>

      <span
        className="w-5 shrink-0 text-center text-xs font-medium tabular-nums"
        style={{ color: 'var(--theme-text-muted)' }}
      >
        {index + 1}
      </span>

      <FileText
        className="h-4 w-4 shrink-0"
        style={{ color: 'var(--theme-text-secondary)' }}
      />

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span
            className="truncate text-sm font-medium"
            style={{ color: 'var(--theme-text-primary)' }}
            title={file.name}
          >
            {file.name}
          </span>
          {file.isEmpty && (
            <span
              className="shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium"
              style={{
                backgroundColor: 'var(--theme-warning-bg)',
                border: '1px solid var(--theme-warning-border)',
                color: 'var(--theme-warning-text)',
              }}
            >
              Empty
            </span>
          )}
        </div>
        <p className="text-xs" style={{ color: 'var(--theme-text-secondary)' }}>
          {formatBytes(file.size)}
        </p>
      </div>

      <button
        type="button"
        onClick={() => onPreview(file.id)}
        aria-label={`Preview ${file.name}`}
        title={`Preview ${file.name}`}
        className="theme-btn-subtle theme-focus flex h-8 w-8 shrink-0 items-center justify-center rounded"
      >
        <Eye className="h-4 w-4" />
      </button>

      <button
        type="button"
        disabled={disabled}
        onClick={() => onRemove(file.id)}
        aria-label={`Remove ${file.name}`}
        className="theme-btn-danger-subtle theme-focus flex h-8 w-8 shrink-0 items-center justify-center rounded disabled:cursor-not-allowed disabled:opacity-50"
      >
        <X className="h-4 w-4" />
      </button>
    </li>
  );
}

export function SortableFileList({
  files,
  disabled,
  onReorder,
  onPreview,
  onRemove,
  onClearAll,
}: SortableFileListProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = files.findIndex((item) => item.id === active.id);
    const newIndex = files.findIndex((item) => item.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    onReorder(arrayMove(files, oldIndex, newIndex));
  };

  return (
    <section
      className="rounded-xl border p-4 sm:p-5"
      style={{
        backgroundColor: 'var(--theme-surface)',
        borderColor: 'var(--theme-border)',
        boxShadow: 'var(--theme-shadow-sm)',
      }}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2
            className="text-sm font-semibold"
            style={{ color: 'var(--theme-text-primary)' }}
          >
            Selected Files
          </h2>
          <span
            data-testid="file-count"
            className="rounded-full px-2.5 py-0.5 text-xs font-medium"
            style={{
              backgroundColor: 'var(--theme-surface-elevated)',
              color: 'var(--theme-text-secondary)',
            }}
          >
            {files.length} {files.length === 1 ? 'file' : 'files'}
          </span>
        </div>

        <button
          type="button"
          disabled={disabled}
          onClick={onClearAll}
          className="theme-btn-subtle theme-focus inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Clear all
        </button>
      </div>

      <p
        className="mb-3 text-xs"
        style={{ color: 'var(--theme-text-secondary)' }}
      >
        Drag handles to reorder. Each file starts a new section in the combined PDF.
      </p>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <SortableContext
          items={files.map((item) => item.id)}
          strategy={verticalListSortingStrategy}
        >
          <ul className="space-y-2" aria-label="Selected Markdown files">
            {files.map((file, index) => (
              <SortableFileRow
                key={file.id}
                file={file}
                index={index}
                disabled={disabled}
                onPreview={onPreview}
                onRemove={onRemove}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
    </section>
  );
}
