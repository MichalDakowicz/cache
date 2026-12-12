import { createBases, parseDoc, selectDocView } from '@cache/core';
import type { Doc, ViewRow } from '@cache/core';
import { onForget } from '../features/sync/forgetHooks';

export type { Base } from '@cache/core';

export type MobileDocsView = 'notes' | 'trash';

const bases = createBases();

/** The base of a doc as it was read from a row; none for one this phone did not read. */
export const docBaseOf = bases.baseOf;

/** The doc each id last became: a row that did not change gives back the same object. */
const made = new Map<string, Doc>();

/** Forgets what was made (the copy is gone): the next read starts fresh. */
export const forgetDocs = (): void => made.clear();
onForget(forgetDocs);

const SCALARS = [
  'title',
  'body',
  'fromNoteId',
  'aiExcluded',
  'workspaceId',
  'trashedAt',
  'updatedAt',
  'createdAt',
] as const;

const sameDoc = (a: Doc, b: Doc): boolean =>
  a.id === b.id &&
  SCALARS.every((k) => a[k] === b[k]) &&
  a.tags.length === b.tags.length &&
  a.tags.every((t, i) => t === b.tags[i]);

/**
 * A doc from a row. One that has not changed since the last read comes back as the very same
 * object, so cards that show it do not draw again when another item is typed in.
 */
export function docFromRow(r: ViewRow): Doc {
  const fresh = parseDoc(r);
  const before = made.get(r.id);
  if (before && sameDoc(before, fresh)) {
    bases.remember(before, r.base);
    return before;
  }
  made.set(r.id, fresh);
  return bases.remember(fresh, r.base);
}

/** One view of the local docs, most recently edited first. Trashed docs appear only in trash. */
export const selectDocs = (rows: ViewRow[], view: MobileDocsView): Doc[] =>
  selectDocView(rows.map(docFromRow), view === 'trash' ? 'trash' : 'docs');
