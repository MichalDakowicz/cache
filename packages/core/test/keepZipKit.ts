import { deflateSync } from 'fflate';
import type { ZipSource } from '../src/keep/zipSource';

/** A source over bytes; `reads.bytes` counts what the reader asked for. */
export function source(bytes: Uint8Array) {
  const reads = { bytes: 0, calls: 0 };
  const src: ZipSource = {
    size: bytes.length,
    read: async (offset, length) => {
      reads.bytes += length;
      reads.calls++;
      return bytes.slice(offset, offset + length);
    },
  };
  return { src, reads };
}

export interface RawEntry {
  name: string;
  data: Uint8Array;
  method?: number;
  flags?: number;
  /** Sizes only after the data, as streaming writers do: the local header says 0. */
  descriptor?: boolean;
  /** 32-bit fields hold ones and the sizes and offset live in the ZIP64 extra field. */
  zip64?: boolean;
  localName?: string;
  /** Length of a zeroed extra field in the local header. */
  localExtra?: number;
  offset?: number;
  /** What the central directory says the size is, whatever the data holds. */
  claim?: number;
}

export interface RawOptions {
  comment?: Uint8Array;
  zip64End?: boolean;
}

const put = (out: number[], value: number, bytes: number) => {
  let v = BigInt(value);
  for (let i = 0; i < bytes; i++, v >>= 8n) out.push(Number(v & 0xffn));
};
const append = (out: number[], bytes: ArrayLike<number>) => {
  for (let i = 0; i < bytes.length; i++) out.push(bytes[i] as number);
};
const text = (s: string) => [...new TextEncoder().encode(s)];

/** A zip written by hand, so shapes fflate never writes (descriptors, ZIP64, bad headers) can be read back. */
export function rawZip(entries: RawEntry[], opts: RawOptions = {}): Uint8Array {
  const out: number[] = [];
  const central: number[] = [];
  for (const e of entries) {
    const method = e.method ?? 8;
    const body = method === 8 ? deflateSync(e.data) : e.data;
    const flags = (e.flags ?? 0) | (e.descriptor ? 8 : 0);
    const at = out.length;
    const name = text(e.localName ?? e.name);
    put(out, 0x04034b50, 4);
    put(out, 20, 2);
    put(out, flags, 2);
    put(out, method, 2);
    put(out, 0, 8);
    put(out, e.descriptor ? 0 : body.length, 4);
    put(out, e.descriptor ? 0 : e.data.length, 4);
    put(out, name.length, 2);
    put(out, e.localExtra ?? 0, 2);
    append(out, name);
    append(out, new Uint8Array(e.localExtra ?? 0));
    append(out, body);
    if (e.descriptor) {
      put(out, 0x08074b50, 4);
      put(out, 0, 4);
      put(out, body.length, 4);
      put(out, e.data.length, 4);
    }
    const cname = text(e.name);
    const extra: number[] = [];
    if (e.zip64) {
      put(extra, 1, 2);
      put(extra, 24, 2);
      put(extra, e.data.length, 8);
      put(extra, body.length, 8);
      put(extra, e.offset ?? at, 8);
    }
    const big = e.zip64 ? 0xffffffff : null;
    put(central, 0x02014b50, 4);
    put(central, 20, 2);
    put(central, 20, 2);
    put(central, flags, 2);
    put(central, method, 2);
    put(central, 0, 8);
    put(central, big ?? body.length, 4);
    put(central, big ?? e.claim ?? e.data.length, 4);
    put(central, cname.length, 2);
    put(central, extra.length, 2);
    put(central, 0, 10);
    put(central, big ?? e.offset ?? at, 4);
    append(central, cname);
    append(central, extra);
  }
  const dirAt = out.length;
  append(out, central);
  const comment = [...(opts.comment ?? [])];
  if (opts.zip64End) {
    const endAt = out.length;
    put(out, 0x06064b50, 4);
    put(out, 44, 8);
    put(out, 45, 2);
    put(out, 45, 2);
    put(out, 0, 8);
    put(out, entries.length, 8);
    put(out, entries.length, 8);
    put(out, central.length, 8);
    put(out, dirAt, 8);
    put(out, 0x07064b50, 4);
    put(out, 0, 4);
    put(out, endAt, 8);
    put(out, 1, 4);
  }
  put(out, 0x06054b50, 4);
  put(out, 0, 4);
  put(out, opts.zip64End ? 0xffff : entries.length, 2);
  put(out, opts.zip64End ? 0xffff : entries.length, 2);
  put(out, opts.zip64End ? 0xffffffff : central.length, 4);
  put(out, opts.zip64End ? 0xffffffff : dirAt, 4);
  put(out, comment.length, 2);
  out.push(...comment);
  return Uint8Array.from(out);
}
