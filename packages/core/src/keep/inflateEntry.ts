import { Inflate } from 'fflate';
import type { KeepEntry } from './centralDir';
import { bad, readExact, viewOf, type ZipSource } from './zipSource';

const LOCAL = 0x04034b50;
/** One push of this size expands to about 1 MB at most (deflate does not go past 1000 to 1). */
const SLICE = 1024;
/** Real entries carry a few bytes of extra field; a big one is only a way to make the reader read. */
const MAX_EXTRA = 4096;
const READ = 16 * 1024;
/** Deflate adds a few bytes per block; more than this over the limit is not a note. */
const SLACK = 64 * 1024;

const same = (a: Uint8Array, b: Uint8Array) =>
  a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * One entry's bytes. The local header is read to find the data and must name the same file as the
 * central directory; the data is read in small steps and counted as it comes out, so a limit
 * stops it long before the header's claim could matter.
 */
export async function readEntry(src: ZipSource, e: KeepEntry, maxBytes: number) {
  if (e.size > maxBytes || e.compressed > maxBytes + SLACK) bad();
  const head = viewOf(await readExact(src, e.offset, 30));
  if (head.getUint32(0, true) !== LOCAL) bad();
  const n = head.getUint16(26, true);
  const extra = head.getUint16(28, true);
  if (extra > MAX_EXTRA) bad();
  const skip = n + extra;
  const rest = await readExact(src, e.offset + 30, skip);
  if (!same(rest.subarray(0, n), e.nameBytes)) bad();
  const start = e.offset + 30 + skip;

  const parts: Uint8Array[] = [];
  let size = 0;
  const take = (c: Uint8Array) => {
    size += c.length;
    if (size > maxBytes) bad();
    parts.push(c);
  };
  if (e.method === 0) take(await readExact(src, start, e.compressed));
  else {
    let ended = false;
    const inflate = new Inflate((c, final) => {
      take(c);
      ended = final;
    });
    for (let at = 0; at < e.compressed; at += READ) {
      const buf = await readExact(src, start + at, Math.min(READ, e.compressed - at));
      for (let s = 0; s < buf.length; s += SLICE) {
        inflate.push(buf.subarray(s, s + SLICE), at + s + SLICE >= e.compressed);
      }
    }
    if (!ended) bad();
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
