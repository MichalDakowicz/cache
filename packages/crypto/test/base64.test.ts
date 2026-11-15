import { afterEach, describe, expect, it, vi } from 'vitest';
import { fromBase64, toBase64 } from '../src';

const samples = [0, 1, 2, 3, 4, 5, 16, 32, 255].map((n) =>
  Uint8Array.from({ length: n }, (_, i) => (i * 37 + n) & 255),
);

afterEach(() => vi.unstubAllGlobals());

describe('base64 without atob and btoa', () => {
  it('gives the same text and bytes as the built-ins', () => {
    const expected = samples.map((s) => toBase64(s));
    const bytes = expected.map((e) => fromBase64(e));
    vi.stubGlobal('atob', undefined);
    vi.stubGlobal('btoa', undefined);
    samples.forEach((s, i) => {
      expect(toBase64(s)).toBe(expected[i]);
      expect(fromBase64(expected[i] ?? '')).toEqual(s);
      expect(bytes[i]).toEqual(s);
    });
  });

  it('accepts missing padding and rejects characters outside the alphabet', () => {
    vi.stubGlobal('atob', undefined);
    expect(fromBase64('YWI')).toEqual(new Uint8Array([97, 98]));
    expect(() => fromBase64('a*b=')).toThrow();
    expect(() => fromBase64('a')).toThrow();
  });
});
