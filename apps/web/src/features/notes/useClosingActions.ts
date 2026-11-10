import { useMemo, useRef } from 'react';
import type { Note } from '@cache/core';
import type { NoteActions } from './useNoteActions';

const MOVES = ['archive', 'unarchive', 'trash', 'restore', 'deleteForever'] as const;

/**
 * Moving the note that is open as a sheet (archive, trash…) closes the sheet, wherever the move
 * came from. The list drops the note on its own only when the sheet's copy came from that list.
 */
export function useClosingActions(
  actions: NoteActions,
  openId: string | undefined,
  close: () => void,
): NoteActions {
  const latest = useRef({ openId, close });
  latest.current = { openId, close };
  return useMemo(() => {
    const wrapped = { ...actions };
    for (const move of MOVES) {
      wrapped[move] = (note: Note) => {
        actions[move](note);
        if (latest.current.openId === note.id) latest.current.close();
      };
    }
    return wrapped;
  }, [actions]);
}
