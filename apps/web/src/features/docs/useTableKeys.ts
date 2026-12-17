import { useCallback, type MutableRefObject } from 'react';
import { type DocEdit, cellKey, tableDelete } from '@cache/core';
import { onEdgeLine } from '../notes/rowCaret';

interface Ctx {
  lines: MutableRefObject<string[]>;
  active: MutableRefObject<number>;
  cell: MutableRefObject<number>;
  /** First line of the selected table, or -1. */
  sel: MutableRefObject<number>;
  el: MutableRefObject<HTMLElement | null>;
  commit: (edit: DocEdit, col: number) => void;
  apply: (edit: DocEdit, col: number) => void;
  render: () => void;
}

const MODIFIERS = ['shift', 'control', 'alt', 'meta'];

/** Keys inside a table cell, and the two-step select-then-delete of a whole table from the lines beside it. */
export function useTableKeys({ lines, active, cell, sel, el, commit, apply, render }: Ctx) {
  const deselect = useCallback(() => {
    if (sel.current < 0) return;
    sel.current = -1;
    render();
  }, [sel, render]);

  /** True when the key was taken (the caller stops). Call after the line's text is synced. */
  const onKey = (
    e: React.KeyboardEvent<HTMLElement>,
    key: string,
    start: number,
    collapsed: boolean,
  ): boolean => {
    const row = active.current;
    if (cell.current >= 0) {
      const element = el.current;
      const act = cellKey(
        {
          key,
          shift: e.shiftKey,
          collapsed,
          start,
          top: !element || onEdgeLine(element, 'first'),
          bottom: !element || onEdgeLine(element, 'last'),
        },
        lines.current,
        row,
        cell.current,
      );
      if (act === undefined) return true;
      e.preventDefault();
      if (act) commit(act, start);
      return true;
    }
    if (sel.current >= 0 && key === 'escape') {
      // only un-selects: left unhandled, the shell would end editing as well
      e.preventDefault();
      deselect();
      return true;
    }
    const del = collapsed ? tableDelete(lines.current, row, key, sel.current) : null;
    if (del) {
      e.preventDefault();
      sel.current = del.sel;
      if (del.edit) apply(del.edit, start);
      else render();
      return true;
    }
    if (!MODIFIERS.includes(key)) deselect();
    return false;
  };

  return { onKey, deselect };
}
