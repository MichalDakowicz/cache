import type { ImportNote } from './toNote';

export interface KeepRow {
  note: ImportNote;
  duplicate: boolean;
}

/** Line ends and trailing space are not text; a leading blank line is, it marks an untitled note. */
const norm = (body: string) =>
  body
    .replace(/\r\n?/g, '\n')
    .replace(/[^\S\n]+$/gm, '')
    .trimEnd();

/**
 * Marks the notes whose text is already in Cache (live, archived or trashed) or earlier in the
 * same import: the same body once line ends and trailing space are ignored.
 */
export function markKeepDuplicates(
  notes: ImportNote[],
  existingBodies: Iterable<string>,
): KeepRow[] {
  const known = new Set<string>();
  for (const body of existingBodies) known.add(norm(body));
  return notes.map((note) => {
    const key = norm(note.body);
    const duplicate = known.has(key);
    known.add(key);
    return { note, duplicate };
  });
}

/** The columns a create carries for an imported note; `remind_at` is explicit so no reminder is read from the text. */
export const keepCreatePatch = (n: ImportNote): Record<string, unknown> => ({
  body: n.body,
  pinned: n.pinned,
  tint: n.tint,
  archived_at: n.archivedAt,
  created_at: n.createdAt,
  updated_at: n.updatedAt,
  remind_at: null,
});
