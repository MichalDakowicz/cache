import { readKeepEntries } from './centralDir';
import { readEntry } from './inflateEntry';
import { parseKeepNote } from './parseNote';
import { toImportNote, type ImportNote } from './toNote';
import type { ZipSource } from './zipSource';

export interface KeepLimits {
  noteBytes: number;
  totalBytes: number;
  notes: number;
}

export const KEEP_LIMITS: KeepLimits = {
  noteBytes: 1024 * 1024,
  totalBytes: 50 * 1024 * 1024,
  notes: 20_000,
};

export type KeepZipResult =
  { kind: 'unreadable' } | { kind: 'ok'; notes: ImportNote[]; trashed: number; withImages: number };

/**
 * Reads a Takeout zip by random access: the central directory first, then only Keep's note JSON,
 * inflated and counted as it comes out. Attachments are never read, whatever the zip's size.
 * Over a limit, a broken or encrypted zip or no Keep notes at all is one `unreadable`.
 */
export async function readKeepZip(
  src: ZipSource,
  opts: { now?: Date; limits?: Partial<KeepLimits> } = {},
): Promise<KeepZipResult> {
  const now = opts.now ?? new Date();
  const limit = { ...KEEP_LIMITS, ...opts.limits };
  const notes: ImportNote[] = [];
  let total = 0;
  let trashed = 0;
  let withImages = 0;
  let shaped = 0;
  try {
    for (const entry of await readKeepEntries(src, limit.notes)) {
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
      if (keep.hasAttachments) withImages++;
      const note = toImportNote(keep, now);
      if (note) notes.push(note);
    }
  } catch {
    return { kind: 'unreadable' };
  }
  return shaped === 0 ? { kind: 'unreadable' } : { kind: 'ok', notes, trashed, withImages };
}
