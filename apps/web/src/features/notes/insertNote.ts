import type { Note } from '@cache/core';

/** Puts a note back into a list that is newest-edited first; a note already there stays as is. */
export function insertNote(all: Note[], note: Note): Note[] {
  if (all.some((n) => n.id === note.id)) return all;
  const at = all.findIndex((n) => n.updatedAt < note.updatedAt);
  return at < 0 ? [...all, note] : [...all.slice(0, at), note, ...all.slice(at)];
}
