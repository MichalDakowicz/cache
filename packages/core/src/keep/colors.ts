import type { Tint } from '../notes/types';

/**
 * Keep's note colours to the nearest of Cache's five tints. Only hue and chroma count (the (a, b)
 * distance in OKLab): Keep's pale palette would otherwise be matched on lightness. A test pins it.
 * DEFAULT and anything unknown: none.
 */
export const KEEP_TINT: Readonly<Record<string, Tint>> = {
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
};
