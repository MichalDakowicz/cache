import type { Doc } from '@cache/core';
import type { NoteFilter } from '../notes/noteFilters';
import { linkHost } from '../notes/noteText';

const WEEK = 7 * 86_400_000;

/** Docs answer to the same chips as notes: never lists, otherwise they read the same. */
export function matchesDocFilter(doc: Doc, filter: NoteFilter, now: number = Date.now()): boolean {
  if (filter.tag && !doc.tags.includes(filter.tag)) return false;
  switch (filter.kind) {
    case 'lists':
      return false;
    case 'links':
      return linkHost(doc.body) !== null;
    case 'week':
      return now - new Date(doc.updatedAt).getTime() < WEEK;
    default:
      return true;
  }
}
