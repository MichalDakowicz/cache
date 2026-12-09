import { useLayoutEffect, type MutableRefObject } from 'react';
import { selectInRow } from '../notes/rowCaret';
import { cellValue } from '../../lib/mdTable';
import type { LineInfo } from './docLines';
import { clearSyntax, paintSyntax } from './syntaxHighlight';

interface Refs {
  lines: MutableRefObject<string[]>;
  active: MutableRefObject<number>;
  cell: MutableRefObject<number>;
  /** Where the caret goes in the line (cell) once it renders; null when nothing moves it. */
  pending: MutableRefObject<number | null>;
  /** Length kept selected after the caret is placed. */
  keep: MutableRefObject<number>;
  el: MutableRefObject<HTMLElement | null>;
}

/** After each render: fills the line being edited, puts the caret (selection) in, paints syntax. */
export function useDocCaret(r: Refs, infos: LineInfo[]): void {
  useLayoutEffect(() => {
    const e = r.el.current;
    const row = r.active.current;
    const pending = r.pending.current;
    if (pending !== null && e && row >= 0) {
      const line = r.lines.current[row] ?? '';
      const text = r.cell.current >= 0 ? cellValue(line, r.cell.current) : line;
      if (e.textContent !== text) e.textContent = text;
      selectInRow(e, pending, pending + r.keep.current);
      r.keep.current = 0;
      r.pending.current = null;
    }
    const info = infos[row];
    if (e && info && info.kind !== 'code') paintSyntax(e, info.kind === 'fence' ? -1 : info.marker);
    else clearSyntax();
  });

  useLayoutEffect(() => clearSyntax, []);
}
