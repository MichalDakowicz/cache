import { useCallback, useEffect, useState } from 'react';
import type { Note } from '@cache/core';
import { useAppEvent } from '../../lib/appEvents';

export interface SheetState {
  opened: Note;
  from: HTMLElement;
  closing: boolean;
}

/** Which note is open as a sheet. Closing is two steps so the sheet can shrink before it unmounts. */
export function useNoteSheet(notes: Note[], loaded: boolean) {
  const [sheet, setSheet] = useState<SheetState | null>(null);

  const open = useCallback((note: Note, from: HTMLElement) => {
    setSheet((current) => current ?? { opened: note, from, closing: false });
  }, []);
  const close = useCallback(() => {
    setSheet((current) => (current && !current.closing ? { ...current, closing: true } : current));
  }, []);
  const done = useCallback(() => setSheet(null), []);

  const live = sheet ? notes.find((n) => n.id === sheet.opened.id) : undefined;
  const gone = !!sheet && loaded && !live;
  useEffect(() => {
    if (gone) close();
  }, [gone, close]);

  useAppEvent('escape', close);

  return { sheet, live, open, close, done };
}
