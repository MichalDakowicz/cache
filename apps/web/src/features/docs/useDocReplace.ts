import { useCallback, type MutableRefObject } from 'react';
import { spotAt } from './docCell';
import { History } from './docHistory';

interface Refs {
  lines: MutableRefObject<string[]>;
  active: MutableRefObject<number>;
  cell: MutableRefObject<number>;
  sel: MutableRefObject<number>;
  pending: MutableRefObject<number | null>;
  history: MutableRefObject<History>;
  render: () => void;
}

/**
 * Puts new text into the editor (a resolved sync conflict) without announcing a change. The line
 * being edited stays active, its caret at the end; undo starts over, since its steps belong to
 * the text that was replaced.
 */
export function useDocReplace(r: Refs): (body: string) => void {
  return useCallback(
    (body: string) => {
      const row = r.active.current;
      r.lines.current = body.split('\n');
      r.history.current = new History();
      r.sel.current = -1;
      if (row >= 0) {
        const at = Math.min(row, r.lines.current.length - 1);
        const spot = spotAt(r.lines.current, at, r.lines.current[at]?.length ?? 0);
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
