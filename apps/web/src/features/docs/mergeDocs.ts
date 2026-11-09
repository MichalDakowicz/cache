import type { Doc, Note } from '@cache/core';

/**
 * Docs sit among the notes by when they were edited. The notes keep their own order (pinned
 * ones first), so a doc is only ever placed in front of an unpinned note that is older.
 */
export function mergeDocs(notes: Note[], docs: Doc[]): (Note | Doc)[] {
  const waiting = [...docs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const out: (Note | Doc)[] = [];
  for (const note of notes) {
    while (!note.pinned && waiting[0] && waiting[0].updatedAt > note.updatedAt) {
      out.push(waiting.shift()!);
    }
    out.push(note);
  }
  return [...out, ...waiting];
}
