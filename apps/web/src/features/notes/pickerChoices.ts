import type { Note } from '@cache/core';

const MAX = 8;

/** The notes the `[[` picker offers: titled, not the open one, not archived or trashed, newest first. */
export function pickerChoices(notes: Note[], currentId: string): Note[] {
  return notes
    .filter((n) => n.id !== currentId && n.title && !n.archivedAt && !n.trashedAt)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, MAX);
}
