import { useMemo } from 'react';
import { mergeLists } from './noteLists';
import type { Section } from './sectionRules';
import { useNotes, type NotesData } from './useNotes';

/**
 * The notes, and beside them the open section's notes (Archive or Trash). `all` answers to
 * every action as one list, so the menus, the sheet and the undo toasts need not know where a
 * note lives. Only `main` is for anything that must not reach an archived or trashed note, such
 * as wikilinks.
 */
export function useNoteLists(section: Section | null, shown: Section) {
  const main = useNotes('notes');
  const side = useNotes(shown, section !== null);
  const { notes: mainNotes, loaded } = main;
  const { notes: sideNotes } = side;
  const all = useMemo<NotesData>(
    () => ({ notes: mergeLists(mainNotes, sideNotes), loaded }),
    [mainNotes, sideNotes, loaded],
  );
  return { main, side, all };
}
