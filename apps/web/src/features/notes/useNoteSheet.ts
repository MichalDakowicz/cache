import { useCallback, useEffect, useRef, useState } from 'react';
import { findNoteByTitle, getNote } from '@cache/core';
import type { Note } from '@cache/core';
import { useAppEvent } from '../../lib/appEvents';

export interface SheetState {
  opened: Note;
  from: HTMLElement;
  closing: boolean;
}

const cardOf = (id: string) =>
  document.querySelector<HTMLElement>(`[data-note-id="${id}"]`) ??
  document.querySelector<HTMLElement>('.notes .page') ??
  document.body;

/** Which note is open as a sheet. Closing is two steps so the sheet can shrink before it unmounts. */
export function useNoteSheet(notes: Note[], loaded: boolean) {
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [fetched, setFetched] = useState<Note | null>(null);
  const next = useRef<Note | null>(null);
  const latest = useRef({ notes, sheet });
  useEffect(() => {
    latest.current = { notes, sheet };
  });

  const open = useCallback((note: Note, from: HTMLElement) => {
    setSheet((current) => current ?? { opened: note, from, closing: false });
  }, []);
  const close = useCallback(() => {
    setSheet((current) => (current && !current.closing ? { ...current, closing: true } : current));
  }, []);
  const done = useCallback(() => {
    setSheet(null);
    const note = next.current;
    next.current = null;
    if (note) requestAnimationFrame(() => open(note, cardOf(note.id)));
  }, [open]);

  /** Opens another note; from an open sheet the current one closes first. */
  const openNote = useCallback(
    (note: Note) => {
      const current = latest.current.sheet;
      if (!current) open(note, cardOf(note.id));
      else if (current.opened.id !== note.id) {
        next.current = note;
        close();
      }
    },
    [open, close],
  );
  const openTitle = useCallback(
    (title: string) => {
      const note = findNoteByTitle(latest.current.notes, title);
      if (note) openNote(note);
    },
    [openNote],
  );

  /** A note asked for by id may sit in another view; it is fetched once and shown from there. */
  const openId = useCallback(
    (id: string) => {
      const known = latest.current.notes.find((n) => n.id === id);
      if (known) return openNote(known);
      void getNote(id).then((note) => {
        if (!note) return;
        setFetched(note);
        openNote(note);
      });
    },
    [openNote],
  );
  useAppEvent('open-note', (e) => openId(e.id));

  const live = sheet
    ? (notes.find((n) => n.id === sheet.opened.id) ??
      (fetched?.id === sheet.opened.id ? fetched : undefined))
    : undefined;
  const gone = !!sheet && loaded && !live;
  useEffect(() => {
    if (gone) close();
  }, [gone, close]);

  useAppEvent('escape', close);

  return { sheet, live, open, close, done, openNote, openTitle };
}
