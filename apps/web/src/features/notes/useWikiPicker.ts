import { useCallback, useEffect, useRef } from 'react';
import type { Note } from '@cache/core';
import { item, openContextMenu, type MenuItem } from '../../ui/menuStore';

const MAX = 8;

/** The note picker behind `[[`: the most recently edited notes, shown as the context menu. */
export function useWikiPicker(notes: Note[], currentId: string) {
  const latest = useRef({ notes, currentId });
  const insert = useRef<(title: string) => void>(() => undefined);
  useEffect(() => {
    latest.current = { notes, currentId };
  });

  const ask = useCallback((at: DOMRect) => {
    const { notes: all, currentId: id } = latest.current;
    const choices = all
      .filter((n) => n.id !== id && n.title)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, MAX);
    if (!choices.length) return;
    const items: MenuItem[] = [
      { kind: 'head', text: 'Link to a note' },
      ...choices.map((n) => item('note', n.title, undefined, () => insert.current(n.title))),
    ];
    openContextMenu(items, at.left, at.bottom + 4);
  }, []);

  const bind = useCallback((fn: (title: string) => void) => {
    insert.current = fn;
  }, []);

  return { ask, bind };
}
