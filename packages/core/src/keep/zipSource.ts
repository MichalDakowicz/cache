/** Random access to a zip: a File on the web, a file handle on the phone. */
export interface ZipSource {
  size: number;
  /** Exactly `length` bytes from `offset`; the reader never asks past `size`. */
  read(offset: number, length: number): Promise<Uint8Array>;
}

export class BadZip extends Error {}

export function bad(): never {
  throw new BadZip('unreadable zip');
}

export async function readExact(src: ZipSource, offset: number, length: number) {
  if (offset < 0 || length < 0 || offset + length > src.size) bad();
  if (length === 0) return new Uint8Array(0);
  const bytes = await src.read(offset, length);
  if (bytes.length !== length) bad();
  return bytes;
}

export const viewOf = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);
