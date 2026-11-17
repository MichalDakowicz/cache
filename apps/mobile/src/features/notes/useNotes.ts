import { useCallback, useEffect, useRef, useState } from 'react';
import { listNotes, subscribeNotes, type Note } from '@cache/core';
import { onAppState } from '../../native/appState';
import { deviceStore } from '../device/deviceState';

const SETTLE_MS = 300;

/** The notes read from the server, refreshed on every change it announces and on returning to the app. */
export function useNotes(): { notes: Note[]; loaded: boolean } {
  const [notes, setNotes] = useState<Note[]>([]);
  const [loaded, setLoaded] = useState(false);
  const ticket = useRef(0);

  const refresh = useCallback(async () => {
    const mine = ++ticket.current;
    try {
      const list = await listNotes({ view: 'notes' });
      if (mine !== ticket.current) return;
      setNotes(list);
      deviceStore.set({ contactAt: Date.now() });
    } catch {
      /* the last list stays; offline reading comes with the local copy */
    } finally {
      if (mine === ticket.current) setLoaded(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void refresh(), SETTLE_MS);
    };
    let stopLive: (() => void) | undefined;
    try {
      stopLive = subscribeNotes(soon);
    } catch {
      /* no live feed: the next return to the app reads again */
    }
    const stopState = onAppState((active) => active && soon());
    return () => {
      clearTimeout(timer);
      stopLive?.();
      stopState();
    };
  }, [refresh]);

  return { notes, loaded };
}
