import { useMemo } from 'react';
import { deriveTitle, extractWikilinks, linkedFrom, mentionedIn } from '@cache/core';
import { selectDocs, selectNotes } from '../sync/rows';
import { useSyncRows } from '../sync/useSyncRows';

/** Notes and docs a doc links to and is mentioned in, from this device's copy. */
export function useDocLinks(id: string | null, body: string) {
  const noteRows = useSyncRows('notes').rows;
  const docRows = useSyncRows('docs').rows;
  const notes = useMemo(() => selectNotes(noteRows, 'notes'), [noteRows]);
  const docs = useMemo(() => selectDocs(docRows, 'docs'), [docRows]);

  // only what the lists depend on, so typing elsewhere in the doc does not redo them
  const title = deriveTitle(body);
  const links = extractWikilinks(body).join('\n');
  const linked = useMemo(
    () =>
      linkedFrom(
        {
          id: id ?? '',
          body: links
            .split('\n')
            .map((t) => `[[${t}]]`)
            .join(' '),
        },
        notes,
        docs,
      ),
    [id, links, notes, docs],
  );
  const mentioned = useMemo(
    () => mentionedIn({ id: id ?? '', title }, notes, docs),
    [id, title, notes, docs],
  );
  return { notes, docs, linked, mentioned };
}
