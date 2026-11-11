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

/** What one view last loaded; it never answers for another view or for a list that is switched off. */
interface Loaded {
  view: NotesView | null;
  notes: Note[];
  done: boolean;
}
const NONE: Loaded = { view: null, notes: [], done: false };

/**
 * One list per view; realtime events refetch it, debounced so a burst is one request. A list
 * that is not `enabled` neither loads nor listens, and is empty: it shows nothing of an earlier
 * view or an earlier opening.
 */
export function useNotes(view: NotesView, enabled = true): NotesData {
  const [state, setState] = useState<Loaded>(NONE);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    if (!enabled) return;
    const ticket = ++latest.current;
    try {
      const next = await listNotes({ view });
      if (ticket === latest.current) setState({ view, notes: next, done: true });
    } catch {
      if (ticket === latest.current) toast('Could not load notes');
    }
  }, [view, enabled]);

  useEffect(() => {
    if (!enabled) {
      latest.current++;
      setState(NONE);
      return;
    }
    setState((s) => (s.view === view && s.done ? { ...s, done: false } : { ...NONE, view }));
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
    setState((s) => ({ ...s, notes: s.notes.map((n) => (n.id === id ? { ...n, ...patch } : n)) }));
  }, []);
  const removeLocal = useCallback((id: string) => {
    setState((s) => ({ ...s, notes: s.notes.filter((n) => n.id !== id) }));
  }, []);
  const restoreLocal = useCallback(
    (note: Note) => setState((s) => ({ ...s, notes: insertNote(s.notes, note) })),
    [],
  );

  const current = enabled && state.view === view;
  return {
    notes: current ? state.notes : [],
    loaded: current && state.done,
    reload,
    patchLocal,
    removeLocal,
    restoreLocal,
  };
}
