import { useColorScheme } from 'react-native';
import { native } from '@cache/tokens/native';

export const space = native.spacing;
export const radius = native.radii;
export const palettes = native.colors;
export type Palette = (typeof palettes)['dark'];

export interface Theme {
  scheme: 'dark' | 'light';
  c: Palette;
  /** The ink colour at an opacity (hover fills, thumbs, grabbers). */
  ink: (alpha: number) => string;
  /** A note tint at an opacity. */
  tint: (name: keyof typeof native.tints, alpha: number) => string;
}

const withAlpha = (rgb: string, alpha: number): string =>
  rgb.replace('rgb(', 'rgba(').replace(')', `,${alpha})`);

const themes: Record<'dark' | 'light', Theme> = {
  dark: make('dark'),
  light: make('light'),
};

function make(scheme: 'dark' | 'light'): Theme {
  const c = palettes[scheme];
  return {
    scheme,
    c,
    ink: (alpha) => withAlpha(c.ink, alpha),
    tint: (name, alpha) => withAlpha(native.tints[name], alpha),
  };
}

/** Follows the system, or the choice made in Settings (applied through Appearance). */
export function useTheme(): Theme {
  return themes[useColorScheme() === 'light' ? 'light' : 'dark'];
}
