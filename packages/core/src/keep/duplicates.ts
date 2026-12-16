import type { ImportNote } from './toNote';

export interface KeepRow {
  note: ImportNote;
  duplicate: boolean;
}

/**
 * What "the same text" means: line ends, spacing around lines and blank lines do not count, and
 * neither does a last line of only #tags (the importer's own label line). Case does.
 */
const norm = (body: string) => {
  const lines = body
    .split(/\r\n?|\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const last = lines[lines.length - 1];
  if (lines.length > 1 && last && last.split(/\s+/).every((w) => /^#\S+$/.test(w))) lines.pop();
  return lines.join('\n');
};

/**
 * Marks the notes whose text is already in Cache (live, archived or trashed) or earlier in the
 * same import: the same title and text once `norm` has evened out spacing and the label line.
 * A note of only pictures has no text to compare and is never a duplicate.
 */
export function markKeepDuplicates(
  notes: ImportNote[],
  existingBodies: Iterable<string>,
): KeepRow[] {
  const known = new Set<string>();
  for (const body of existingBodies) known.add(norm(body));
  return notes.map((note) => {
    const key = norm(note.body);
    if (!key && note.images.length) return { note, duplicate: false };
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
