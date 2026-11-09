import { useCallback, useEffect, useRef, useState } from 'react';
import { findNoteByTitle, getNote } from '@cache/core';
import type { Note } from '@cache/core';
import { useAppEvent } from '../../lib/appEvents';

export interface SheetState {
  opened: Note;
  /** The card the sheet grows from and shrinks into; null when there is none on screen. */
  from: HTMLElement | null;
  closing: boolean;
  /** Closing to open another note: the sheet fades and the scrim stays. */
  swap: boolean;
  /** Counts "Remind me" asks, so the sheet adds one remind line per ask. */
  remind: number;
}

/** The note's card if it is on screen; a card scrolled away or filtered out gives null. */
function cardOf(id: string): HTMLElement | null {
  const card = document.querySelector<HTMLElement>(`[data-note-id="${id}"]`);
  const r = card?.getBoundingClientRect();
  const seen = !!r && r.width > 0 && r.bottom > 0 && r.top < innerHeight;
  return seen ? card : null;
}

/** Which note is open as a sheet. Closing is two steps so the sheet can shrink before it unmounts. */
export function useNoteSheet(notes: Note[], loaded: boolean) {
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [fetched, setFetched] = useState<Note | null>(null);
  const next = useRef<Note | null>(null);
  const latest = useRef({ notes, sheet });
  useEffect(() => {
    latest.current = { notes, sheet };
  });

  const open = useCallback((note: Note, from: HTMLElement | null, remind = 0) => {
    setSheet((current) => current ?? { opened: note, from, closing: false, swap: false, remind });
  }, []);
  /** Adds a `remind me ` line to the note: to the open sheet, or to the sheet it opens. */
  const remind = useCallback(
    (note: Note) => {
      const current = latest.current.sheet;
      if (!current) open(note, cardOf(note.id), 1);
      else if (current.opened.id === note.id && !current.closing) {
        setSheet({ ...current, remind: current.remind + 1 });
      }
    },
    [open],
  );
  const close = useCallback((swap = false) => {
    setSheet((current) =>
      current && !current.closing ? { ...current, closing: true, swap } : current,
    );
  }, []);
  const done = useCallback(() => {
    const note = next.current;
    next.current = null;
    // a swap goes straight to the next note, so there is no frame without a sheet or scrim
    setSheet(
      note ? { opened: note, from: cardOf(note.id), closing: false, swap: false, remind: 0 } : null,
    );
  }, []);

  /** Opens another note; from an open sheet the current one closes first. */
  const openNote = useCallback(
    (note: Note) => {
      const current = latest.current.sheet;
      if (!current) open(note, cardOf(note.id));
      else if (current.opened.id !== note.id) {
        next.current = note;
        close(true);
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

  useAppEvent('escape', () => close());

  const closePlain = useCallback(() => close(), [close]);

  return { sheet, live, open, remind, close: closePlain, done, openNote, openTitle };
}
