import { useCallback, useEffect, useRef, useState } from 'react';
import { listNotes, purgeTrash, subscribeNotes } from '@cache/core';
import type { Note, NotesView } from '@cache/core';
import { insertNote } from './insertNote';
import { toast } from '../../lib/toast';

const REFETCH_DELAY = 250;

export interface NotesData {
  notes: Note[];
  loaded: boolean;
  reload: () => Promise<void>;
  /** Shows a change right away; the next reload replaces it with the server's answer. */
  patchLocal: (id: string, patch: Partial<Note>) => void;
  removeLocal: (id: string) => void;
  /** Puts a note that was taken out back, without asking the server. */
  restoreLocal: (note: Note) => void;
}

/**
 * One list per view; realtime events refetch it, debounced so a burst is one request. A list
 * that is not `enabled` neither loads nor listens, and keeps what it last showed.
 */
export function useNotes(view: NotesView, enabled = true): NotesData {
  const [notes, setNotes] = useState<Note[]>([]);
  const [loaded, setLoaded] = useState(false);
  const latest = useRef(0);
  const shownView = useRef(view);

  const reload = useCallback(async () => {
    if (!enabled) return;
    const ticket = ++latest.current;
    try {
      const next = await listNotes({ view });
      if (ticket === latest.current) {
        setNotes(next);
        setLoaded(true);
      }
    } catch {
      if (ticket === latest.current) toast('Could not load notes');
    }
  }, [view, enabled]);

  useEffect(() => {
    if (!enabled) return;
    if (shownView.current !== view) {
      shownView.current = view;
      setNotes([]);
    }
    setLoaded(false);
    void reload();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = subscribeNotes(() => {
      clearTimeout(timer);
      timer = setTimeout(() => void reload(), REFETCH_DELAY);
    });
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [reload, view, enabled]);

  useEffect(() => {
    if (view === 'notes') void purgeTrash().catch(() => undefined);
  }, [view]);

  const patchLocal = useCallback((id: string, patch: Partial<Note>) => {
    setNotes((all) => all.map((n) => (n.id === id ? { ...n, ...patch } : n)));
  }, []);
  const removeLocal = useCallback((id: string) => {
    setNotes((all) => all.filter((n) => n.id !== id));
  }, []);

  const restoreLocal = useCallback((note: Note) => setNotes((all) => insertNote(all, note)), []);

  return { notes, loaded, reload, patchLocal, removeLocal, restoreLocal };
}
