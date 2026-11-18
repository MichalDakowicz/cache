import { describe, expect, it } from 'vitest';
import { tints } from '../../../tokens/src/tokens';
import { KEEP_TINT } from './colors';

/** Keep's note palette (light theme) as RGB. */
const KEEP_RGB: Record<string, [number, number, number]> = {
  RED: [0xf2, 0x8b, 0x82],
  ORANGE: [0xfb, 0xbc, 0x04],
  YELLOW: [0xff, 0xf4, 0x75],
  GREEN: [0xcc, 0xff, 0x90],
  TEAL: [0xa7, 0xff, 0xeb],
  BLUE: [0xcb, 0xf0, 0xf8],
  CERULEAN: [0xae, 0xcb, 0xfa],
  DARK_BLUE: [0xae, 0xcb, 0xfa],
  PURPLE: [0xd7, 0xae, 0xfb],
  PINK: [0xfd, 0xcf, 0xe8],
  BROWN: [0xe6, 0xc9, 0xa8],
  GRAY: [0xe8, 0xea, 0xed],
};

const lin = (c: number) => {
  const x = c / 255;
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
};

/** The (a, b) of OKLab: hue and chroma, no lightness. */
function ab([r, g, b]: readonly number[]): [number, number] {
  const [R, G, B] = [lin(r ?? 0), lin(g ?? 0), lin(b ?? 0)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

const dist = (x: readonly number[], y: readonly number[]) => {
  const [a1, b1] = ab(x);
  const [a2, b2] = ab(y);
  return Math.hypot(a1 - a2, b1 - b2);
};

describe('KEEP_TINT', () => {
  it('is the nearest tint for every Keep colour', () => {
    for (const [name, rgb] of Object.entries(KEEP_RGB)) {
      const nearest = Object.entries(tints).sort(
        (a, b) => dist(a[1], rgb) - dist(b[1], rgb),
      )[0]?.[0];
      expect(KEEP_TINT[name], name).toBe(nearest);
    }
  });

  it('is pinned', () => {
    expect(KEEP_TINT).toEqual({
      RED: 'clay',
      ORANGE: 'sand',
      YELLOW: 'sand',
      GREEN: 'sage',
      TEAL: 'sage',
      BLUE: 'slate',
      CERULEAN: 'slate',
      DARK_BLUE: 'slate',
      PURPLE: 'mist',
      PINK: 'mist',
      BROWN: 'sand',
      GRAY: 'slate',
    });
  });
});
