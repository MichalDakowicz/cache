import { mergeDocs, type Doc, type Note } from '@cache/core';

export type GridItem = Note | Doc;

/** Only notes have a checklist: that is how a grid item says which card it needs. */
export const isNote = (item: GridItem): item is Note => 'checklist' in item;

/** Notes and docs are separate id spaces: what tells two cards apart (React key, measured height). */
export const gridKey = (kind: 'note' | 'doc', id: string): string => `${kind}:${id}`;
export const itemKey = (item: GridItem): string => gridKey(isNote(item) ? 'note' : 'doc', item.id);

/** The cards of one grid in order: docs among the notes by when they were edited. */
export const gridItems = (notes: Note[], docs: Doc[]): GridItem[] =>
  docs.length === 0 ? notes : mergeDocs(notes, docs);

/** "Everything else" is named only when something sits under it: a note or a doc. */
export const hasEverythingElse = (rest: readonly Note[], docs: readonly Doc[]): boolean =>
  rest.length + docs.length > 0;
