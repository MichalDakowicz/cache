import { Unzip, UnzipInflate, UnzipPassThrough, type UnzipFile } from 'fflate';
import { parseKeepNote } from './parseNote';
import { toImportNote, type ImportNote } from './toNote';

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

type Chunks = AsyncIterable<Uint8Array> | ReadableStream<Uint8Array>;

/** Small slices bound what one push can inflate at once (a bomb expands about 1000 to 1). */
const SLICE = 16 * 1024;

/** `Keep/<name>.json` directly inside a folder named Keep; the name is only ever compared as text. */
const isKeepJson = (name: string): boolean => {
  const parts = name.split('/');
  return parts.length >= 2 && parts[parts.length - 2] === 'Keep' && /\.json$/.test(name);
};

async function* iterate(src: Chunks): AsyncGenerator<Uint8Array> {
  if (!('getReader' in src)) return yield* src;
  const reader = src.getReader();
  try {
    for (;;) {
      const r = await reader.read();
      if (r.done) return;
      yield r.value;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

/**
 * Streams the zip once, inflating only Keep's note JSON and counting the bytes that really come
 * out. Over a limit, a broken zip or no Keep notes at all is one `unreadable`.
 */
export async function readKeepZip(
  chunks: Chunks,
  opts: { now?: Date; limits?: Partial<KeepLimits> } = {},
): Promise<KeepZipResult> {
  const now = opts.now ?? new Date();
  const limit = { ...KEEP_LIMITS, ...opts.limits };
  const notes: ImportNote[] = [];
  let failed = false;
  let total = 0;
  let entries = 0;
  let trashed = 0;
  let withImages = 0;
  let shaped = 0;
  let open = 0;

  const take = (json: string) => {
    let value: unknown;
    try {
      value = JSON.parse(json);
    } catch {
      return;
    }
    const keep = parseKeepNote(value);
    if (!keep) return;
    shaped++;
    if (keep.trashed) return void trashed++;
    if (keep.hasAttachments) withImages++;
    const note = toImportNote(keep, now);
    if (note) notes.push(note);
  };

  const start = (file: UnzipFile) => {
    if (!isKeepJson(file.name)) return;
    if (++entries > limit.notes) return void (failed = true);
    const parts: Uint8Array[] = [];
    let size = 0;
    open++;
    file.ondata = (err, data, final) => {
      if (failed) return;
      size += data.length;
      total += data.length;
      if (err || size > limit.noteBytes || total > limit.totalBytes) {
        failed = true;
        file.terminate();
        return;
      }
      parts.push(data);
      if (final) open--;
      if (final) take(new TextDecoder().decode(concat(parts, size)));
    };
    file.start();
  };

  const unzip = new Unzip(start);
  unzip.register(UnzipInflate);
  unzip.register(UnzipPassThrough);
  try {
    for await (const chunk of iterate(chunks)) {
      for (let at = 0; at < chunk.length && !failed; at += SLICE) {
        unzip.push(chunk.subarray(at, at + SLICE));
      }
      if (failed) break;
    }
    if (!failed) unzip.push(new Uint8Array(0), true);
  } catch {
    failed = true;
  }
  return failed || open > 0 || shaped === 0
    ? { kind: 'unreadable' }
    : { kind: 'ok', notes, trashed, withImages };
}

function concat(parts: Uint8Array[], size: number): Uint8Array {
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
