import { useCallback, useEffect, useRef } from 'react';
import { type Note, isRefused } from '@cache/core';
import { openContextMenu, registerContextMenu } from '../../ui/menuStore';
import { useRefusedRows } from '../sync/useRefusedRows';
import { noteMenu } from './noteMenu';
import { viewOfNote } from '@cache/core';
import type { NoteActions } from './useNoteActions';

interface Options {
  /** Every note on the page, whether in the notes, the Archive or the Trash. */
  notes: Note[];
  actions: NoteActions;
  open: (note: Note, card: HTMLElement) => void;
  remind: (note: Note) => void;
}

const cardOf = (note: Note) => document.querySelector<HTMLElement>(`[data-note-id="${note.id}"]`);

/**
 * Right-click and the more button share one menu. Single keys act on the card under the
 * pointer while nothing is being typed (P pin, E archive, Del delete, Enter open, Ctrl C copy).
 */
export function useNoteMenus({ notes, actions, open, remind }: Options) {
  const refused = useRefusedRows();
  const latest = useRef({ notes, actions, open, remind, refused });
  useEffect(() => {
    latest.current = { notes, actions, open, remind, refused };
  });

  const menuFor = useCallback((note: Note, more = false) => {
    const { actions: a, open: o, remind, refused: bad } = latest.current;
    return noteMenu(note, {
      view: viewOfNote(note),
      actions: a,
      remind,
      more,
      refused: isRefused(bad, 'notes', note.id),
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
      // a key something else already took (a folder pill's Delete) is not the card's too
      if (e.defaultPrevented) return;
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        target.closest('input, textarea, select, [contenteditable], a, .fold-row')
      ) {
        return;
      }
      if (document.querySelector('.sheet')) return;
      const card = document.querySelector<HTMLElement>('.note:hover');
      const { notes: all, actions: a, open: o, remind: r } = latest.current;
      const note = all.find((n) => n.id === card?.dataset.noteId);
      if (!card || !note) return;
      const v = viewOfNote(note);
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
