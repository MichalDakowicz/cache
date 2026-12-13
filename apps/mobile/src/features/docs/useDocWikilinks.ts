import { useCallback } from 'react';
import { resolveWikiLink } from '../../lib/docWikiLink';
import { useNotes } from '../notes/useNotes';
import { openDoc, openNote } from '../notes/noteNav';
import { useDocs } from './useDocs';

/** What a tap on a [[title]] does: opens the note of that name, else the doc; nothing when none matches. */
export function useDocWikilinks(self: string | null, beforeOpen: () => void) {
  const { all: notes } = useNotes();
  const { all: docs } = useDocs();
  return useCallback(
    (title: string) => {
      const hit = resolveWikiLink(title, self ?? '', notes, docs);
      if (!hit) return;
      beforeOpen();
      if (hit.kind === 'note') openNote(hit.id);
      else openDoc(hit.id);
    },
    [notes, docs, self, beforeOpen],
  );
}
