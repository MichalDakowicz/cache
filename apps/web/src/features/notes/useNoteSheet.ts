import { useCallback, useEffect, useRef, useState } from 'react';
import { findNoteByTitle } from '@cache/core';
import type { Note } from '@cache/core';
import { useAppEvent } from '../../lib/appEvents';
import { closeOpen, openInList } from '../../lib/nav';
import { useOpenTarget } from '../../lib/useRoute';
import { firstPullSettled, whenFirstPullSettled } from '../sync/firstPull';
import { findRow } from '../sync/openRow';
import { noteFromRow } from '../sync/rows';
import { getSyncEngine } from '../sync/syncInstance';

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

/**
 * Which note is open as a sheet. `notes` finds a note by id (any list); `linkable` is what a
 * [[title]] may point to (not the Archive or Trash). The address says which one: the user's moves push it, and
 * Back, Forward or a reload set the sheet from it. Closing is two steps so the sheet can
 * shrink before it unmounts.
 */
export function useNoteSheet(notes: Note[], loaded: boolean, linkable: Note[] = notes) {
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [fetched, setFetched] = useState<Note | null>(null);
  const next = useRef<Note | null>(null);
  const latest = useRef({ notes, sheet, linkable });
  useEffect(() => {
    latest.current = { notes, sheet, linkable };
  });

  const show = useCallback((note: Note, from: HTMLElement | null, remind = 0) => {
    setSheet((current) => current ?? { opened: note, from, closing: false, swap: false, remind });
  }, []);
  /** From a card or menu: the address moves to the note, then the sheet grows. */
  const open = useCallback(
    (note: Note, from: HTMLElement | null, remind = 0) => {
      openInList('note', note.id);
      show(note, from, remind);
    },
    [show],
  );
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

  /** Shows another note; from an open sheet the current one closes first. */
  const showNote = useCallback(
    (note: Note) => {
      const current = latest.current.sheet;
      if (!current) show(note, cardOf(note.id));
      else if (current.opened.id !== note.id) {
        next.current = note;
        close(true);
      }
    },
    [show, close],
  );
  /** A link, backlink or picked note gets its own step, so Back returns to the note it left. */
  const openNote = useCallback(
    (note: Note) => {
      openInList('note', note.id);
      showNote(note);
    },
    [showNote],
  );
  const openTitle = useCallback(
    (title: string) => {
      const note = findNoteByTitle(latest.current.linkable, title);
      if (note) openNote(note);
    },
    [openNote],
  );

  /**
   * A note asked for by id may sit in another view, or not be on this device yet: it is looked up
   * in the copy, after the first pull, then on the server, and shown from there.
   */
  const showId = useCallback(
    (id: string) => {
      const known = latest.current.notes.find((n) => n.id === id);
      if (known) return showNote(known);
      const find = getSyncEngine().then((engine) =>
        findRow(
          engine,
          { settled: firstPullSettled, whenSettled: whenFirstPullSettled },
          'notes',
          id,
        ),
      );
      void find
        .catch(() => null)
        .then((row) => {
          // an id that no longer exists leaves the address on the list, silently
          if (!row) return closeOpen('note');
          const note = noteFromRow(row);
          setFetched(note);
          showNote(note);
        });
    },
    [showNote],
  );
  useAppEvent('open-note', (e) => {
    openInList('note', e.id);
    showId(e.id);
  });

  // the address decides: Back, Forward, a reload or a typed link open, swap or close the sheet
  const target = useOpenTarget();
  const wanted = target?.kind === 'note' ? target.id : null;
  useEffect(() => {
    const now = latest.current.sheet;
    if (wanted) {
      if (now?.opened.id !== wanted) showId(wanted);
    } else if (now) close();
  }, [wanted, showId, close]);

  const live = sheet
    ? (notes.find((n) => n.id === sheet.opened.id) ??
      (fetched?.id === sheet.opened.id ? fetched : undefined))
    : undefined;
  const gone = !!sheet && loaded && !live;

  /** The user closing: the address leaves the note too. */
  const closePlain = useCallback(() => {
    const now = latest.current.sheet;
    if (now && !now.closing) closeOpen('note');
    close();
  }, [close]);
  useEffect(() => {
    if (gone) closePlain();
  }, [gone, closePlain]);

  useAppEvent('escape', closePlain);

  return { sheet, live, open, remind, close: closePlain, done, openNote, openTitle, wanted };
}
