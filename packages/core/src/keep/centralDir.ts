import { bad, readExact, viewOf, type ZipSource } from './zipSource';

export interface KeepEntry {
  name: string;
  nameBytes: Uint8Array;
  method: 0 | 8;
  /** Sizes and offset as the central directory states them: checked, never allocated from. */
  compressed: number;
  size: number;
  offset: number;
}

const EOCD = 0x06054b50;
const EOCD64 = 0x06064b50;
const LOCATOR64 = 0x07064b50;
const CENTRAL = 0x02014b50;
const MAX_TAIL = 22 + 0xffff;
const MAX_DIR = 64 * 1024 * 1024;
const LARGE = 0xffffffff;

const inKeep = (name: string): boolean => {
  const parts = name.split('/');
  return parts.length >= 2 && parts[parts.length - 2] === 'Keep' && !name.endsWith('/');
};

/** `Keep/<name>.json` directly inside a folder named Keep; the name is only ever compared as text. */
export const isKeepJson = (name: string): boolean => inKeep(name) && /\.json$/.test(name);

/** A picture in a Keep folder: only these use up `maxMedia`, so a big export's .html never does. */
const isKeepPicture = (name: string): boolean =>
  inKeep(name) && /\.(jpe?g|png|webp|gif|avif|heic|heif)$/i.test(name);

const big = (v: DataView, at: number): number => {
  const n = v.getBigUint64(at, true);
  return n > BigInt(Number.MAX_SAFE_INTEGER) ? bad() : Number(n);
};

/** Where the central directory is, from the End Of Central Directory (ZIP64 when it says so). */
async function locate(src: ZipSource): Promise<{ offset: number; size: number }> {
  const length = Math.min(src.size, MAX_TAIL);
  const tail = await readExact(src, src.size - length, length);
  const v = viewOf(tail);
  for (let i = length - 22; i >= 0; i--) {
    // a comment must run exactly to the end of the file, or the signature is just bytes
    if (v.getUint32(i, true) !== EOCD || i + 22 + v.getUint16(i + 20, true) !== length) continue;
    if (v.getUint16(i + 4, true) !== 0 || v.getUint16(i + 6, true) !== 0) return bad();
    const at = src.size - length + i;
    const size = v.getUint32(i + 12, true);
    const offset = v.getUint32(i + 16, true);
    if (size !== LARGE && offset !== LARGE && v.getUint16(i + 10, true) !== 0xffff) {
      return { offset, size };
    }
    const loc = viewOf(await readExact(src, at - 20, 20));
    if (loc.getUint32(0, true) !== LOCATOR64) return bad();
    const z = viewOf(await readExact(src, big(loc, 8), 56));
    if (z.getUint32(0, true) !== EOCD64 || z.getUint32(16, true) || z.getUint32(20, true)) bad();
    return { offset: big(z, 48), size: big(z, 40) };
  }
  return bad();
}

/** The sizes and offset a ZIP64 extra field holds for the 32-bit fields that overflowed. */
function zip64(extra: Uint8Array, e: { compressed: number; size: number; offset: number }) {
  const v = viewOf(extra);
  for (let q = 0; q + 4 <= extra.length; q += 4 + v.getUint16(q + 2, true)) {
    if (v.getUint16(q, true) !== 1) continue;
    let at = q + 4;
    const end = at + v.getUint16(q + 2, true);
    for (const key of ['size', 'compressed', 'offset'] as const) {
      if (e[key] !== LARGE) continue;
      if (at + 8 > end) bad();
      e[key] = big(v, at);
      at += 8;
    }
    return;
  }
}

export interface KeepEntries {
  notes: KeepEntry[];
  /** The pictures of a Keep folder (attachments), by full name; at most `maxMedia`. */
  media: Map<string, KeepEntry>;
}

/**
 * Walks the central directory and returns only Keep's entries, validated: at most `max` notes (one
 * more is a refusal) and the first `maxMedia` pictures.
 */
export async function readKeepEntries(
  src: ZipSource,
  max: number,
  maxMedia = 0,
): Promise<KeepEntries> {
  const where = await locate(src);
  if (where.size > MAX_DIR) bad();
  const dir = await readExact(src, where.offset, where.size);
  const v = viewOf(dir);
  const out: KeepEntry[] = [];
  const media = new Map<string, KeepEntry>();
  const offsets = new Set<number>();
  const decoder = new TextDecoder();
  for (let p = 0; p < dir.length;) {
    if (p + 46 > dir.length || v.getUint32(p, true) !== CENTRAL) bad();
    const n = v.getUint16(p + 28, true);
    const x = v.getUint16(p + 30, true);
    const next = p + 46 + n + x + v.getUint16(p + 32, true);
    if (next > dir.length) bad();
    const nameBytes = dir.subarray(p + 46, p + 46 + n);
    const name = decoder.decode(nameBytes);
    const note = isKeepJson(name);
    if (note || (isKeepPicture(name) && media.size < maxMedia)) {
      if (note && out.length >= max) bad();
      const method = v.getUint16(p + 10, true);
      if (v.getUint16(p + 8, true) & 1 || (method !== 0 && method !== 8)) bad();
      const e = {
        compressed: v.getUint32(p + 20, true),
        size: v.getUint32(p + 24, true),
        offset: v.getUint32(p + 42, true),
      };
      zip64(dir.subarray(p + 46 + n, p + 46 + n + x), e);
      // two entries over one local header is a crafted zip: each would be read again in full
      if (offsets.has(e.offset)) bad();
      offsets.add(e.offset);
      if (note) out.push({ name, nameBytes, method, ...e });
      else media.set(name, { name, nameBytes, method, ...e });
    }
    p = next;
  }
  return { notes: out, media };
}
