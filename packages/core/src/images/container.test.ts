import { describe, expect, it } from 'vitest';
import { sniffContainer, stripGif, stripWebp } from './container';
import { keptFrames } from './keptFrames';

const text = (s: string) => Array.from(s, (c) => c.charCodeAt(0));
const cat = (...p: number[][]) => Uint8Array.from(p.flat());
const le32 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];

// a real 1x1 GIF89a (two frames), with a comment and an XMP block around the loop block
const GCE = [0x21, 0xf9, 4, 0, 10, 0, 0, 0];
const FRAME = [0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x44, 1, 0];
const LOOP = [0x21, 0xff, 11, ...text('NETSCAPE2.0'), 3, 1, 0, 0, 0];
const XMP = [0x21, 0xff, 11, ...text('XMP DataXMP'), 4, 1, 2, 3, 4, 0];
const COMMENT = [0x21, 0xfe, 3, 65, 66, 67, 0];
const GIF_HEAD = [...text('GIF89a'), 1, 0, 1, 0, 0x80, 0, 0, 0, 0, 0, 255, 255, 255];
const gif = (...blocks: number[][]) => cat(GIF_HEAD, ...blocks, [0x3b]);

const chunk = (name: string, payload: number[]) => [
  ...text(name),
  ...le32(payload.length),
  ...payload,
  ...(payload.length % 2 ? [0] : []),
];
// animated WebP, 3x2 canvas, EXIF and XMP flags set, GPS-looking EXIF chunk
const vp8x = chunk('VP8X', [0x02 | 0x08 | 0x04, 0, 0, 0, 2, 0, 0, 1, 0, 0]);
const ANMF = chunk('ANMF', [0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 1, 0, 0, 10, 0, 0, 0, 1, 2, 3]);
const exif = chunk('EXIF', text('Exif\0\0GPS 52.1N'));
const xmp = chunk('XMP ', text('<x:xmpmeta/>'));
const webp = (...chunks: number[][]) => {
  const body = [...text('WEBP'), ...chunks.flat()];
  return cat(text('RIFF'), le32(body.length), body);
};

describe('sniffContainer', () => {
  it('reads the container from the bytes', () => {
    expect(sniffContainer(gif(FRAME))).toBe('gif');
    expect(sniffContainer(webp(vp8x))).toBe('webp');
    expect(sniffContainer(cat([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpeg');
    expect(sniffContainer(cat([0x89], text('PNG'), [13, 10, 26, 10]))).toBe('png');
    const ftyp = (brand: string, ...more: string[]) =>
      cat(le32(16 + more.length * 4), text('ftyp'), text(brand), [0, 0, 0, 0], ...more.map(text));
    expect(sniffContainer(ftyp('heic'))).toBe('heic');
    expect(sniffContainer(ftyp('mif1', 'avif'))).toBe('avif');
  });

  it('refuses what is not a picture', () => {
    expect(sniffContainer(cat(text('<html>not a picture')))).toBeNull();
    expect(sniffContainer(cat(le32(16), text('ftypisom'), [0, 0, 0, 0]))).toBeNull();
  });
});

describe('stripGif', () => {
  it('drops comments and XMP, keeps frames and the loop count', () => {
    const out = stripGif(gif(GCE, XMP, LOOP, COMMENT, FRAME, GCE, FRAME));
    expect(out.bytes).toEqual(gif(GCE, LOOP, FRAME, GCE, FRAME));
    expect([out.width, out.height]).toEqual([1, 1]);
  });

  it('throws on a cut-off file', () => {
    expect(() => stripGif(gif(FRAME).subarray(0, 30))).toThrow();
    expect(() => stripGif(cat(GIF_HEAD, [0x99]))).toThrow();
  });
});

describe('stripWebp', () => {
  it('drops EXIF and XMP, clears their flags, fixes the RIFF size, keeps frames', () => {
    const out = stripWebp(webp(vp8x, ANMF, exif, xmp));
    const want = webp(chunk('VP8X', [0x02, 0, 0, 0, 2, 0, 0, 1, 0, 0]), ANMF);
    expect(out.bytes).toEqual(want);
    expect([out.width, out.height]).toEqual([3, 2]);
    expect(Buffer.from(out.bytes).includes(Buffer.from('GPS'))).toBe(false);
  });

  it('throws on a chunk that runs past the end', () => {
    const cut = webp(vp8x, ANMF).slice(0, -4);
    expect(() => stripWebp(cut)).toThrow();
  });
});

describe('keptFrames', () => {
  const all = (b: Uint8Array) => () => b;

  it('cuts EXIF and XMP out of an animated WebP and keeps its frames', async () => {
    const file = webp(vp8x, ANMF, exif, xmp);
    const out = await keptFrames('webp', file.subarray(0, 64), all(file));
    expect(out?.bytes).toEqual(webp(chunk('VP8X', [0x02, 0, 0, 0, 2, 0, 0, 1, 0, 0]), ANMF));
    expect([out?.width, out?.height]).toEqual([3, 2]);
  });

  it('cuts XMP out of an animated GIF; a still GIF and a still WebP are left to be re-encoded', async () => {
    const anim = gif(GCE, XMP, LOOP, FRAME, GCE, FRAME);
    expect((await keptFrames('gif', anim, all(anim)))?.bytes).toEqual(
      gif(GCE, LOOP, FRAME, GCE, FRAME),
    );
    const still = gif(GCE, XMP, FRAME);
    expect(await keptFrames('gif', still, all(still))).toBeNull();
    const flat = webp(chunk('VP8X', [0x08, 0, 0, 0, 2, 0, 0, 1, 0, 0]), exif);
    expect(await keptFrames('webp', flat, all(flat))).toBeNull();
    expect(await keptFrames('avif', anim, all(anim))).toBeNull();
  });
});
