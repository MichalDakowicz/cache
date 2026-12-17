import { maskImageLines } from '../images/tokens';
import type { Note } from './types';

const WIKILINK = /\[\[([^[\]\n]+?)\]\]/g;
const key = (title: string) => title.trim().toLowerCase();

/** Titles inside [[double brackets]], unique, in order of appearance. */
export function extractWikilinks(body: string): string[] {
  const seen = new Map<string, string>();
  for (const m of maskImageLines(body).matchAll(WIKILINK)) {
    const title = (m[1] ?? '').trim();
    if (title && !seen.has(key(title))) seen.set(key(title), title);
  }
  return [...seen.values()];
}

/** The note a [[title]] points to; the most recently edited wins when titles repeat. */
export function findNoteByTitle(notes: Note[], title: string): Note | undefined {
  return notes
    .filter((n) => key(n.title) === key(title))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
}

/** Notes that mention the given note by [[title]], newest first. */
export function backlinksTo(notes: Note[], note: Pick<Note, 'id' | 'title'>): Note[] {
  const target = key(note.title);
  if (!target) return [];
  return notes
    .filter((n) => n.id !== note.id && extractWikilinks(n.body).some((t) => key(t) === target))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
