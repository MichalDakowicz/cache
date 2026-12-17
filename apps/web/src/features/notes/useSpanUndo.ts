import { useMemo, useRef } from 'react';
import type { bodyBlocks } from '@cache/core';

/**
 * One-step undo of the last replaced span. Putting rows into the page clears the browser's own
 * undo, so without this a select-all and one stray key would lose the body. It applies only while
 * the text reads as the replace left it; after further typing the browser's undo comes first.
 */
export function useSpanUndo(read: () => string, commit: (edit: bodyBlocks.Edit) => void) {
  const last = useRef<{ rows: bodyBlocks.Row[]; focus: bodyBlocks.Focus; after: string } | null>(
    null,
  );
  return useMemo(
    () => ({
      /** Call once the replace is committed. */
      keep: (rows: bodyBlocks.Row[], focus: bodyBlocks.Focus) => {
        last.current = { rows, focus, after: read() };
      },
      forget: () => {
        last.current = null;
      },
      /** False when there is nothing to put back: the key is then the browser's. */
      undo: () => {
        const to = last.current;
        if (!to || read() !== to.after) return false;
        last.current = null;
        commit({ rows: to.rows, focus: to.focus });
        return true;
      },
    }),
    [read, commit],
  );
}
