import { colors, motion, radii, spacing, tintAlpha, tints, typography } from './tokens.js';
import type { Palette, Rgb } from './tokens.js';

const rgb = (t: Rgb, a?: number) =>
  a === undefined ? `rgb(${t.join(',')})` : `rgba(${t.join(',')},${a})`;

type NativePalette = Omit<Palette, 'ink' | 'glass'> & {
  ink: string;
  glass: string;
  /** Glass dock and pill fill (glass at 60%). */
  glassFill: string;
};

const toNative = (p: Palette): NativePalette => ({
  ...p,
  ink: rgb(p.ink),
  glass: rgb(p.glass),
  glassFill: rgb(p.glass, 0.6),
});

/** Plain object for React Native. */
export const native = {
  colors: { dark: toNative(colors.dark), light: toNative(colors.light) },
  tints: Object.fromEntries(Object.entries(tints).map(([k, v]) => [k, rgb(v)])) as Record<
    keyof typeof tints,
    string
  >,
  tintAlpha,
  spacing,
  radii,
  motion: { in: motion.in, out: motion.out, ease: [0.2, 0.75, 0.15, 1], easeOut: [0.4, 0, 1, 1] },
  typography: {
    base: typography.base,
    size: typography.size,
    weight: typography.weight,
    tracking: typography.tracking,
    /** Font family names as registered by the app's font loader. */
    family: { sans: 'Geist', mono: 'Geist Mono' },
  },
} as const;
