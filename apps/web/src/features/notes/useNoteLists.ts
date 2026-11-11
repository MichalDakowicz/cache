import { useMemo } from 'react';
import type { Note } from '@cache/core';
import type { Section } from './sectionRules';
import { useNotes, type NotesData } from './useNotes';

/**
 * The notes, and beside them the open section's notes (Archive or Trash). `all` answers to
 * every action as one list: a change shows in whichever list holds the note, a reload refetches
 * both, so the menus, the sheet and the undo toasts need not know where a note lives.
 */
export function useNoteLists(section: Section | null, shown: Section) {
  const main = useNotes('notes');
  const side = useNotes(shown, section !== null);
  const { notes: mainNotes, reload: reloadMain, patchLocal: patchMain } = main;
  const { notes: sideNotes, reload: reloadSide, patchLocal: patchSide } = side;
  const { removeLocal: removeMain, restoreLocal: restoreMain } = main;
  const { removeLocal: removeSide, restoreLocal: restoreSide } = side;

  const all = useMemo<NotesData>(
    () => ({
      notes: [...mainNotes, ...sideNotes],
      loaded: main.loaded,
      reload: async () => {
        await Promise.all([reloadMain(), reloadSide()]);
      },
      patchLocal: (id, patch) => {
        patchMain(id, patch);
        patchSide(id, patch);
      },
      removeLocal: (id) => {
        removeMain(id);
        removeSide(id);
      },
      restoreLocal: (note: Note) =>
        (note.archivedAt || note.trashedAt ? restoreSide : restoreMain)(note),
    }),
    [
      mainNotes,
      sideNotes,
      main.loaded,
      reloadMain,
      reloadSide,
      patchMain,
      patchSide,
      removeMain,
      removeSide,
      restoreMain,
      restoreSide,
    ],
  );
  return { main, side, all };
}
