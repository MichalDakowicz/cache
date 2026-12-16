import { checkImageInput, MAX_INPUT_BYTES } from '../images/limits';
import { readKeepEntries, type KeepEntry } from './centralDir';
import { readEntry } from './inflateEntry';
import { parseKeepNote, type KeepNote } from './parseNote';
import { toImportNote, type ImportNote, type KeepImage } from './toNote';
import type { ZipSource } from './zipSource';

export interface KeepLimits {
  noteBytes: number;
  totalBytes: number;
  notes: number;
  /** Pictures: one file, all of them together, and how many files of the Keep folder are looked at. */
  imageBytes: number;
  totalImageBytes: number;
  images: number;
}

export const KEEP_LIMITS: KeepLimits = {
  noteBytes: 1024 * 1024,
  totalBytes: 50 * 1024 * 1024,
  notes: 20_000,
  imageBytes: MAX_INPUT_BYTES,
  totalImageBytes: 512 * 1024 * 1024,
  images: 20_000,
};

export type KeepZipResult =
  | { kind: 'unreadable' }
  /** withImages: notes with an attachment that could not be imported (not a picture, missing, too big). */
  | { kind: 'ok'; notes: ImportNote[]; trashed: number; withImages: number };

const folderOf = (name: string) => name.slice(0, name.lastIndexOf('/') + 1);

/**
 * Reads a Takeout zip by random access: the central directory first, then only Keep's note JSON
 * and the pictures those notes name, inflated and counted as they come out; other files are never
 * read, whatever the zip's size. Over a note limit, a broken or encrypted zip or no Keep notes at
 * all is one `unreadable`; a picture that cannot be read only counts in `withImages`.
 */
export async function readKeepZip(
  src: ZipSource,
  opts: { now?: Date; limits?: Partial<KeepLimits> } = {},
): Promise<KeepZipResult> {
  const now = opts.now ?? new Date();
  const limit = { ...KEEP_LIMITS, ...opts.limits };
  const notes: ImportNote[] = [];
  let total = 0;
  let imageTotal = 0;
  let trashed = 0;
  let withImages = 0;
  let shaped = 0;

  async function pictures(keep: KeepNote, at: string, media: Map<string, KeepEntry>) {
    const out: KeepImage[] = [];
    for (const a of keep.attachments) {
      const entry = a.filePath ? media.get(`${folderOf(at)}${a.filePath}`) : undefined;
      if (!entry || checkImageInput(a.mimetype, entry.size) !== 'ok') continue;
      const room = Math.min(limit.imageBytes, limit.totalImageBytes - imageTotal);
      try {
        const bytes = await readEntry(src, entry, room);
        imageTotal += Math.max(bytes.length, entry.compressed);
        out.push({ bytes, mime: a.mimetype.toLowerCase(), name: a.filePath });
      } catch {
        // over a limit or damaged: this picture stays behind, the note still comes
      }
    }
    return out;
  }

  try {
    const { notes: entries, media } = await readKeepEntries(src, limit.notes, limit.images);
    for (const entry of entries) {
      const room = Math.min(limit.noteBytes, limit.totalBytes - total);
      const bytes = await readEntry(src, entry, room);
      // compressed bytes count too: an entry that inflates to nothing must still use up the budget
      total += Math.max(bytes.length, entry.compressed);
      let value: unknown;
      try {
        value = JSON.parse(new TextDecoder().decode(bytes));
      } catch {
        continue;
      }
      const keep = parseKeepNote(value);
      if (!keep) continue;
      shaped++;
      if (keep.trashed) {
        trashed++;
        continue;
      }
      const images = keep.attachments.length ? await pictures(keep, entry.name, media) : [];
      if (images.length < keep.attachments.length) withImages++;
      const note = toImportNote(keep, now, images);
      if (note) notes.push(note);
    }
  } catch {
    return { kind: 'unreadable' };
  }
  return shaped === 0 ? { kind: 'unreadable' } : { kind: 'ok', notes, trashed, withImages };
}
