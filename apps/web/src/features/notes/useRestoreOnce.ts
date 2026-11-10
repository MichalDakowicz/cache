import { useEffect, useRef } from 'react';
import type { Note, NotesView } from '@cache/core';
import { clearResume, type Resume } from './resume';
import type { NotesData } from './useNotes';

/**
 * On the first load of the notes list, reopens the note this device had open when it was left,
 * if it is still there. The caret and scroll are put back by the sheet itself.
 */
export function useRestoreOnce(
  restored: React.MutableRefObject<Resume | null>,
  view: NotesView,
  data: NotesData,
  open: (note: Note, from: HTMLElement) => void,
  /** The address already names a note: it is the one reopened, the saved position only fits it. */
  addressed: boolean,
) {
  const tried = useRef(false);
  useEffect(() => {
    if (tried.current || !data.loaded || view !== 'notes') return;
    tried.current = true;
    if (addressed) return;
    const note = data.notes.find((n) => n.id === restored.current?.id);
    const card = note && document.querySelector<HTMLElement>(`[data-note-id="${note.id}"]`);
    if (note && card) open(note, card);
    else {
      restored.current = null;
      clearResume();
    }
  }, [data.loaded, data.notes, view, open, restored, addressed]);
}
