export interface MarkdownFileItem {
  id: string;
  name: string;
  size: number;
  content: string;
  isEmpty: boolean;
}

export type ConversionPhase =
  | 'idle'
  | 'preparing'
  | 'rendering'
  | 'done'
  | 'error';

export interface ConversionProgress {
  phase: ConversionPhase;
  currentFile: number;
  totalFiles: number;
  label: string;
}

export interface GeneratedPdf {
  blobUrl: string;
  filename: string;
  pageCount: number;
  sizeBytes: number;
  skippedEmptyCount: number;
}
