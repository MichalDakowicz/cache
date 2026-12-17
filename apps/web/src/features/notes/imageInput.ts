import type { ClipboardEvent, DragEvent } from 'react';

const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer.types).includes('Files');

/** Paste and drop of files anywhere on a note's surface. A paste that carries text stays text. */
export function imageInput(take: (files: File[], point?: { x: number; y: number }) => void) {
  return {
    onPaste: (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData.files ?? []);
      if (!files.length || e.clipboardData.getData('text/plain').trim()) return;
      e.preventDefault();
      take(files);
    },
    onDragOver: (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault();
    },
    onDrop: (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      take(Array.from(e.dataTransfer.files), { x: e.clientX, y: e.clientY });
    },
  };
}
