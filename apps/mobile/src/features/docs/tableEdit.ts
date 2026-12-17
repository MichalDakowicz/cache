import { cellKey, cellValue, setCell } from '@cache/core';
import type { EditCtx } from './useDocEditor';

/**
 * What a table cell does, through core's table helpers (the web's keys, minus Tab: moving between
 * cells is a tap): Enter adds a row (an empty last row ends the table), Backspace in an empty last
 * row removes it, Backspace in an empty table removes the block.
 */
export function tableEdit({ lines, put, store, focus, sel, redraw }: EditCtx) {
  const key = (name: 'enter' | 'backspace', row: number, cell: number) => {
    const { start, end } = sel.current;
    return cellKey(
      { key: name, shift: false, collapsed: start === end, start, top: true, bottom: true },
      lines(),
      row,
      cell,
    );
  };
  return {
    /** A cell's text changed: the line is rewritten with it (pipes escaped, kept on one line). */
    onCell: (row: number, cell: number, text: string) => {
      const cur = lines();
      const next = setCell(cur[row] ?? '', cell, text.replace(/\s*[\r\n]+\s*/g, ' '));
      if (next !== cur[row]) store(cur.map((l, i) => (i === row ? next : l)));
    },
    cellEnter: (row: number, cell: number) => {
      const edit = key('enter', row, cell);
      if (edit) put(edit);
    },
    cellBackspace: (row: number, cell: number) => {
      const edit = key('backspace', row, cell);
      if (edit) put(edit);
    },
    activateCell: (row: number, cell: number) => {
      focus(row, cell, cellValue(lines()[row] ?? '', cell).length);
      redraw();
    },
  };
}
