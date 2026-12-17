/** What a picture file really is, from its first bytes (never from the picker's word for it). */
export type Container = 'gif' | 'webp' | 'png' | 'jpeg' | 'heic' | 'avif';

const ascii = (b: Uint8Array, at: number, n: number): string =>
  String.fromCharCode(...b.subarray(at, at + n));

export function sniffContainer(b: Uint8Array): Container | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b[0] === 0x89 && ascii(b, 1, 3) === 'PNG' && b[4] === 0x0d && b[5] === 0x0a) return 'png';
  const gif = ascii(b, 0, 6);
  if (gif === 'GIF87a' || gif === 'GIF89a') return 'gif';
  if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return 'webp';
  if (ascii(b, 4, 4) !== 'ftyp') return null;
  // major brand, then the compatible ones, inside the box
  const end = Math.min(b.length, new DataView(b.buffer, b.byteOffset).getUint32(0) || b.length);
  const brands: string[] = [ascii(b, 8, 4)];
  for (let at = 16; at + 4 <= end; at += 4) brands.push(ascii(b, at, 4));
  if (brands.some((x) => x === 'avif' || x === 'avis')) return 'avif';
  const heic = ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1'];
  return brands.some((x) => heic.includes(x)) ? 'heic' : null;
}

const le16 = (b: Uint8Array, at: number): number => (b[at] ?? 0) | ((b[at + 1] ?? 0) << 8);
const le32 = (b: Uint8Array, at: number): number => (le16(b, at) | (le16(b, at + 2) << 16)) >>> 0;
function bad(what: string): never {
  throw new Error(`not a picture: ${what}`);
}

export interface Stripped {
  bytes: Uint8Array;
  width: number;
  height: number;
}

/**
 * A GIF without its comments and application blocks (XMP lives there) except the NETSCAPE loop
 * count; frames stay, counted. Throws on a file that is cut off or not made of GIF blocks.
 */
export function stripGif(b: Uint8Array): Stripped & { frames: number } {
  const parts: Uint8Array[] = [];
  let frames = 0;
  const width = le16(b, 6);
  const height = le16(b, 8);
  if (!width || !height) bad('gif size');
  let at = 13 + ((b[10] ?? 0) & 0x80 ? 3 << (((b[10] ?? 0) & 7) + 1) : 0);
  parts.push(b.subarray(0, at));
  const subBlocks = (from: number): number => {
    let p = from;
    while ((b[p] ?? bad('gif cut off')) !== 0) p += (b[p] as number) + 1;
    return p + 1;
  };
  while (true) {
    const tag = b[at] ?? bad('gif cut off');
    if (tag === 0x3b) break;
    let next: number;
    if (tag === 0x21) {
      next = subBlocks(at + 2);
      const label = b[at + 1];
      const loop = label === 0xff && ascii(b, at + 3, 11) === 'NETSCAPE2.0';
      if (label !== 0xfe && (label !== 0xff || loop)) parts.push(b.subarray(at, next));
    } else if (tag === 0x2c) {
      const table = (b[at + 9] ?? 0) & 0x80 ? 3 << (((b[at + 9] ?? 0) & 7) + 1) : 0;
      next = subBlocks(at + 11 + table);
      parts.push(b.subarray(at, next));
      frames++;
    } else bad('gif block');
    if (next > b.length) bad('gif cut off');
    at = next;
  }
  parts.push(Uint8Array.of(0x3b));
  return { bytes: join(parts), width, height, frames };
}

/**
 * A WebP without its EXIF and XMP chunks, the VP8X flags cleared to match; frames stay. Throws
 * on a file whose chunks run past its end.
 */
export function stripWebp(b: Uint8Array): Stripped {
  const total = le32(b, 4) + 8;
  if (total > b.length || total < 20) bad('webp size');
  const parts: Uint8Array[] = [b.subarray(0, 12)];
  let width = 0;
  let height = 0;
  for (let at = 12; at < total;) {
    const name = ascii(b, at, 4);
    const next = at + 8 + le32(b, at + 4) + (le32(b, at + 4) % 2);
    if (next > total) bad('webp chunk');
    if (name === 'VP8X') {
      const head = b.slice(at, next);
      head[8] = (head[8] ?? 0) & ~0x0c;
      width = 1 + le16(head, 12) + ((head[14] ?? 0) << 16);
      height = 1 + le16(head, 15) + ((head[17] ?? 0) << 16);
      parts.push(head);
    } else if (name !== 'EXIF' && name !== 'XMP ') parts.push(b.subarray(at, next));
    at = next;
  }
  if (!width || !height) bad('webp canvas');
  const bytes = join(parts);
  new DataView(bytes.buffer).setUint32(4, bytes.length - 8, true);
  return { bytes, width, height };
}

function join(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
