import { dropImageLines } from '../images/tokens';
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
  const lines = dropImageLines(body)
    .split(/\r\n?|\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const last = lines[lines.length - 1];
  if (lines.length > 1 && last && last.split(/\s+/).every((w) => /^#\S+$/.test(w))) lines.pop();
  return lines.join('\n');
};

/** A note already in Cache; `images` are the file names of its pictures. */
export type KnownNote = string | { body: string; images: string[] };

const withNames = (key: string, names: string[]) => [key, ...[...names].sort()].join('\n');

/** Pictures with at most a title: the text alone does not tell two of them apart. */
const picturesOnly = (note: ImportNote, key: string) =>
  note.images.length > 0 && (!key || (!key.includes('\n') && !note.body.startsWith('\n')));

/**
 * Marks the notes that are already in Cache (live, archived or trashed) or earlier in the same
 * import: the same title and text once `norm` has evened out spacing and the label line. A note
 * of only pictures also needs the same file names.
 */
export function markKeepDuplicates(notes: ImportNote[], existing: Iterable<KnownNote>): KeepRow[] {
  const known = new Set<string>();
  for (const one of existing) {
    const { body, images } = typeof one === 'string' ? { body: one, images: [] } : one;
    const key = norm(body);
    known.add(key);
    if (images.length) known.add(withNames(key, images));
  }
  return notes.map((note) => {
    let key = norm(note.body);
    if (picturesOnly(note, key)) {
      const names = note.images.map((i) => i.name);
      key = withNames(key, names);
    }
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
