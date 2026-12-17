import { useEffect, useRef, useState } from 'react';
import type { OutlineItem } from '@cache/core';
import { headingRow } from '../../lib/docOutline';
import { HIDE_MS } from '../../ui/motion';
import type { DocEditorApi } from './useDocEditor';

/**
 * The outline sheet's state and what a tapped heading does: the sheet closes, then the doc
 * scrolls to that line and the caret lands on it.
 */
export function useOutlineJump(editor: DocEditorApi) {
  const [outline, setOutline] = useState(false);
  const [jump, setJump] = useState<{ row: number; n: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const pick = (item: OutlineItem) => {
    setOutline(false);
    clearTimeout(timer.current);
    const id = editor.ids[item.line];
    // the sheet is its own window until it has slid away: the caret can only land after, on the
    // heading where it is by then (a sync may have moved or removed it)
    timer.current = setTimeout(() => {
      const row = headingRow(item, id, editor.ids, editor.lines);
      if (row < 0) return;
      setJump((j) => ({ row, n: (j?.n ?? 0) + 1 }));
      editor.activate(row);
    }, HIDE_MS + 40);
  };

  return {
    visible: outline,
    jump,
    pick,
    open: () => setOutline(true),
    close: () => setOutline(false),
  };
}
