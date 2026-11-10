import { useEffect, useMemo, useState } from 'react';
import {
  deriveTitle,
  extractWikilinks,
  linkedFrom,
  listDocs,
  listNotes,
  mentionedIn,
} from '@cache/core';
import type { Doc, Note } from '@cache/core';

/** Notes and docs a doc links to and is mentioned in; the lists are read once when the doc opens. */
export function useDocLinks(id: string | null, body: string) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [docs, setDocs] = useState<Doc[]>([]);

  useEffect(() => {
    let live = true;
    void listNotes({ view: 'notes' }).then(
      (n) => live && setNotes(n),
      () => undefined,
    );
    void listDocs({ view: 'docs' }).then(
      (d) => live && setDocs(d),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, []);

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
