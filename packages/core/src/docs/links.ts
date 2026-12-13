import { extractWikilinks } from '../notes/links';
import type { Note } from '../notes/types';
import { selectDocView, selectView } from '../noteWork/rows';
import type { Doc } from './types';

interface Titled {
  id: string;
  title: string;
  body: string;
  updatedAt: string;
}

export interface LinkTarget {
  kind: 'note' | 'doc';
  id: string;
  title: string;
}

const key = (title: string) => title.trim().toLowerCase();
const newest = (a: Titled, b: Titled) => b.updatedAt.localeCompare(a.updatedAt);
const named = (list: Titled[], title: string) =>
  list.filter((x) => key(x.title) === key(title)).sort(newest)[0];

/** Notes and docs this doc points to with [[title]]; a note wins over a doc of the same name. */
export function linkedFrom(
  doc: Pick<Doc, 'id' | 'body'>,
  notes: Titled[],
  docs: Titled[],
): LinkTarget[] {
  const others = docs.filter((d) => d.id !== doc.id);
  const out: LinkTarget[] = [];
  for (const title of extractWikilinks(doc.body)) {
    const note = named(notes, title);
    const other = named(others, title);
    if (note) out.push({ kind: 'note', id: note.id, title: note.title });
    else if (other) out.push({ kind: 'doc', id: other.id, title: other.title });
  }
  return out;
}

/** Notes and docs that mention this doc by [[title]], newest first. */
export function mentionedIn(
  doc: Pick<Doc, 'id' | 'title'>,
  notes: Titled[],
  docs: Titled[],
): LinkTarget[] {
  const target = key(doc.title);
  if (!target) return [];
  const mentions = (x: Titled) => extractWikilinks(x.body).some((t) => key(t) === target);
  const hits = [
    ...notes.filter(mentions).map((x) => ({ kind: 'note' as const, x })),
    ...docs.filter((d) => d.id !== doc.id && mentions(d)).map((x) => ({ kind: 'doc' as const, x })),
  ];
  return hits
    .sort((a, b) => newest(a.x, b.x))
    .map((h) => ({ kind: h.kind, id: h.x.id, title: h.x.title }));
}

/**
 * What a tap on a [[title]] in a doc opens: the first note of that name as the notes view lists
 * them (pinned first, then the newest; archived and trashed left out), else the newest other live
 * doc. Every workspace counts, as on the web: a link names a title, not a place.
 */
export function wikiTarget(
  title: string,
  self: string,
  notes: Note[],
  docs: Doc[],
): LinkTarget | null {
  const wanted = title.toLowerCase();
  const named = (x: { title: string }) => x.title.trim().toLowerCase() === wanted;
  const note = selectView(notes, 'notes').find(named);
  if (note) return { kind: 'note', id: note.id, title: note.title };
  const doc = selectDocView(docs, 'docs').find((d) => named(d) && d.id !== self);
  return doc ? { kind: 'doc', id: doc.id, title: doc.title } : null;
}
