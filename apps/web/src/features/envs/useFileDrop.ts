import { useState, type DragEvent } from 'react';

const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer.types).includes('Files');

/** Types of the dragged files when the browser tells them during the drag; empty when it does not. */
const dragTypes = (e: DragEvent) =>
  Array.from(e.dataTransfer.items ?? [])
    .filter((i) => i.kind === 'file')
    .map((i) => i.type);

/**
 * A drop target for one file: `over` is true while a file is dragged across it; `target` is what it landed on.
 * With `accepts`, a file of another type is ignored, and a drag known to carry only such files does not light up.
 */
export function useFileDrop(
  onFile: (file: File, target: EventTarget) => void,
  accepts?: (type: string) => boolean,
) {
  const [over, setOver] = useState(false);
  return {
    over,
    handlers: {
      onDragOver: (e: DragEvent) => {
        if (!hasFiles(e)) return;
        const types = dragTypes(e);
        if (accepts && types.length && types.every((t) => t && !accepts(t))) return;
        e.preventDefault();
        setOver(true);
      },
      onDragLeave: (e: DragEvent) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      },
      onDrop: (e: DragEvent) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setOver(false);
        const files = Array.from(e.dataTransfer.files);
        const file = accepts ? files.find((f) => accepts(f.type)) : files[0];
        if (file) onFile(file, e.target);
      },
    },
  };
}
