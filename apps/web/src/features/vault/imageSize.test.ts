import { describe, expect, it } from 'vitest';
import { imageSize } from './imageSize';

const bytes = (...parts: (number | string)[]) =>
  Uint8Array.from(
    parts.flatMap((p) => (typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : [p])),
  );
const be32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const le16 = (n: number) => [n & 255, n >> 8];

describe('image size from the header', () => {
  it('reads a PNG', () => {
    const b = bytes(0x89, 'PNG', 13, 10, 26, 10, ...be32(13), 'IHDR', ...be32(640), ...be32(480));
    expect(imageSize(b)).toEqual({ width: 640, height: 480 });
  });
  it('reads a GIF', () => {
    expect(imageSize(bytes('GIF89a', ...le16(300), ...le16(200)))).toEqual({
      width: 300,
      height: 200,
    });
  });
  it('reads a JPEG past other segments', () => {
    const b = bytes(
      0xff,
      0xd8,
      0xff,
      0xe0,
      0,
      4,
      0,
      0,
      0xff,
      0xc2,
      0,
      11,
      8,
      0x03,
      0xe8,
      0x07,
      0xd0,
      3,
      0,
      0,
    );
    expect(imageSize(b)).toEqual({ width: 2000, height: 1000 });
  });
  it('reads the three WebP kinds', () => {
    const head = bytes('RIFF', 0, 0, 0, 0, 'WEBP');
    const x = bytes(...head, 'VP8X', 10, 0, 0, 0, 0, 0, 0, 0, ...[99, 0, 0], ...[49, 0, 0]);
    expect(imageSize(x)).toEqual({ width: 100, height: 50 });
    const bits = 399 | (299 << 14);
    const l = bytes(
      ...head,
      'VP8L',
      5,
      0,
      0,
      0,
      0x2f,
      bits & 255,
      (bits >> 8) & 255,
      (bits >> 16) & 255,
      (bits >>> 24) & 255,
    );
    expect(imageSize(l)).toEqual({ width: 400, height: 300 });
    const lossy = bytes(
      ...head,
      'VP8 ',
      10,
      0,
      0,
      0,
      0,
      0,
      0,
      0x9d,
      0x01,
      0x2a,
      ...le16(320),
      ...le16(240),
    );
    expect(imageSize(lossy)).toEqual({ width: 320, height: 240 });
  });
  it('is null for anything else', () => {
    expect(imageSize(bytes('BM', 0, 0, 0, 0))).toBeNull();
    expect(imageSize(bytes())).toBeNull();
  });
});
