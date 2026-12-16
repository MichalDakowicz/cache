import { useCallback, useRef, type ClipboardEvent, type MutableRefObject } from 'react';
import { pasteLines, type Edit } from './docEdit';
import { pasteTable } from './docTable';

interface Ctx {
  lines: MutableRefObject<string[]>;
  active: MutableRefObject<number>;
  cell: MutableRefObject<number>;
  sync: () => void;
  caret: () => { start: number; end: number };
  apply: (edit: Edit, col: number) => void;
}

/** Text with line breaks pasted into the line being edited: rows, a table, or one cell's words. */
export function useDocPaste(ctx: Ctx) {
  const c = useRef(ctx);
  c.current = ctx;
  return useCallback((e: ClipboardEvent<HTMLElement>) => {
    const { lines, active, cell, sync, caret, apply } = c.current;
    const pasted = e.clipboardData.getData('text/plain');
    if (!/[\r\n]/.test(pasted)) return;
    e.preventDefault();
    if (cell.current >= 0) {
      document.execCommand('insertText', false, pasted.trim().split(/\s*[\r\n]+\s*/).join(' '));
      return;
    }
    sync();
    const { start, end } = caret();
    const grid = pasted.includes('\t')
      ? pasteTable(lines.current, active.current, start, end, pasted)
      : null;
    if (grid) return apply(grid, start);
    apply(pasteLines(lines.current, active.current, start, end, pasted), start);
  }, []);
}
