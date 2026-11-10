import { useCallback, useEffect, useRef } from 'react';
import type { Note, NotesView } from '@cache/core';
import { openContextMenu, registerContextMenu } from '../../ui/menuStore';
import { noteMenu } from './noteMenu';
import type { NoteActions } from './useNoteActions';

interface Options {
  notes: Note[];
  view: NotesView;
  actions: NoteActions;
  open: (note: Note, card: HTMLElement) => void;
  remind: (note: Note) => void;
}

const cardOf = (note: Note) => document.querySelector<HTMLElement>(`[data-note-id="${note.id}"]`);

/**
 * Right-click and the more button share one menu. Single keys act on the card under the
 * pointer while nothing is being typed (P pin, E archive, Del delete, Enter open, Ctrl C copy).
 */
export function useNoteMenus({ notes, view, actions, open, remind }: Options) {
  const latest = useRef({ notes, view, actions, open, remind });
  useEffect(() => {
    latest.current = { notes, view, actions, open, remind };
  });

  const menuFor = useCallback((note: Note, more = false) => {
    const { view: v, actions: a, open: o, remind } = latest.current;
    return noteMenu(note, {
      view: v,
      actions: a,
      remind,
      more,
      open: (n) => {
        const card = cardOf(n);
        if (card) o(n, card);
      },
    });
  }, []);

  useEffect(
    () =>
      registerContextMenu('note', (el) => {
        const note = latest.current.notes.find((n) => n.id === el.dataset.noteId);
        return note ? menuFor(note) : [];
      }),
    [menuFor],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        target.matches('input, textarea, select, [contenteditable]')
      ) {
        return;
      }
      if (document.querySelector('.sheet')) return;
      const card = document.querySelector<HTMLElement>('.note:hover');
      const { notes: all, view: v, actions: a, open: o, remind: r } = latest.current;
      const note = all.find((n) => n.id === card?.dataset.noteId);
      if (!card || !note) return;
      const key = e.key.toLowerCase();
      if (e.ctrlKey || e.metaKey) {
        if (key === 'c' && !String(getSelection() ?? '')) a.copy(note);
        return;
      }
      if (e.altKey || e.shiftKey) return;
      if (key === 'enter') o(note, card);
      else if (v === 'trash') {
        if (key === 'delete') a.deleteForever(note);
      } else if (key === 'p') a.pin(note);
      else if (key === 'r') r(note);
      else if (key === 'e') (v === 'archive' ? a.unarchive : a.archive)(note);
      else if (key === 'delete') a.trash(note);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  return useCallback(
    (note: Note, button: HTMLElement) => {
      const r = button.getBoundingClientRect();
      openContextMenu(menuFor(note, true), r.left, r.bottom + 4);
    },
    [menuFor],
  );
}
