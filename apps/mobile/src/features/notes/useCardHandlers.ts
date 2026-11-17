import { useMemo } from 'react';
import { menus, openNote } from './noteNav';
import type { CardHandlers } from './NoteCard';

/** A tap opens the note from its card; a long press opens the card's menu from the finger. */
export function useCardHandlers(): CardHandlers {
  return useMemo(
    () => ({
      onOpen: (note, from) => openNote(note.id, from),
      onMenu: (note, from, at) => menus.set({ popover: { id: note.id, from, at } }),
    }),
    [],
  );
}
