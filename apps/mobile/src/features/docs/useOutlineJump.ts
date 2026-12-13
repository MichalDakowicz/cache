import { useEffect, useRef, useState } from 'react';
import type { OutlineItem } from '@cache/core';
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
    // the sheet is its own window until it has slid away: the caret can only land after
    timer.current = setTimeout(() => {
      if (item.line >= editor.lines.length) return;
      setJump((j) => ({ row: item.line, n: (j?.n ?? 0) + 1 }));
      editor.activate(item.line);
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
