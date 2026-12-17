import { useCallback } from 'react';
import { wikiTarget } from '@cache/core';
import { useNotes } from '../notes/useNotes';
import { openDoc, openNote } from '../notes/noteNav';
import { useDocs } from './useDocs';

/** What a tap on a [[title]] does, as on the web (`wikiTarget`); nothing when none matches. */
export function useDocWikilinks(self: string | null, beforeOpen: () => void) {
  const { all: notes } = useNotes();
  const { all: docs } = useDocs();
  return useCallback(
    (title: string) => {
      const hit = wikiTarget(title, self ?? '', notes, docs);
      if (!hit) return;
      beforeOpen();
      if (hit.kind === 'note') openNote(hit.id);
      else openDoc(hit.id);
    },
    [notes, docs, self, beforeOpen],
  );
}
