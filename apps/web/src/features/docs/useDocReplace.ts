import { useCallback, type MutableRefObject } from 'react';
import { splitImages, type ImageFrame } from '@cache/core';
import { caretRow } from '../sync/caretRow';
import { spotAt } from '@cache/core';
import { History } from './docHistory';

interface Refs {
  lines: MutableRefObject<string[]>;
  frame: MutableRefObject<ImageFrame>;
  active: MutableRefObject<number>;
  cell: MutableRefObject<number>;
  sel: MutableRefObject<number>;
  pending: MutableRefObject<number | null>;
  history: MutableRefObject<History>;
  render: () => void;
  /** The caret's column in the active line as it is typed now. */
  column: () => number;
}

/**
 * Puts new text into the editor (a resolved sync conflict, or another device's version) without
 * announcing a change. The line being edited stays active at the same column, moved with the lines
 * added or removed above it; undo starts over, since its steps belong to the text that was replaced.
 */
export function useDocReplace(r: Refs): (body: string) => void {
  return useCallback(
    (body: string) => {
      const row = r.active.current;
      const col = row >= 0 ? r.column() : 0;
      const before = r.lines.current;
      r.frame.current = splitImages(body);
      r.lines.current = r.frame.current.text.split('\n');
      r.history.current = new History();
      r.sel.current = -1;
      if (row >= 0) {
        const at = caretRow(before, r.lines.current, row);
        const spot = spotAt(r.lines.current, at, Math.min(col, r.lines.current[at]?.length ?? 0));
        r.active.current = spot.row;
        r.cell.current = spot.cell;
        r.pending.current = spot.offset;
      }
      r.render();
    },
    // the refs and render are stable
    [],
  );
}
