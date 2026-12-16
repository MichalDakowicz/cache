import type { ClipboardEvent, MutableRefObject } from 'react';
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

/** A paste of several lines into the edited one; a single line is left to the browser. */
export function pasteInto(e: ClipboardEvent<HTMLElement>, c: Ctx): void {
  const pasted = e.clipboardData.getData('text/plain');
  if (!/[\r\n]/.test(pasted)) return;
  e.preventDefault();
  if (c.cell.current >= 0) {
    document.execCommand('insertText', false, pasted.trim().split(/\s*[\r\n]+\s*/).join(' '));
    return;
  }
  c.sync();
  const { start, end } = c.caret();
  const grid = pasted.includes('\t')
    ? pasteTable(c.lines.current, c.active.current, start, end, pasted)
    : null;
  if (grid) return c.apply(grid, start);
  c.apply(pasteLines(c.lines.current, c.active.current, start, end, pasted), start);
}
