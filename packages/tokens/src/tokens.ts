/** Source of truth for Cache design tokens. Values come from design/desktop/proto.css. */

export type Rgb = readonly [number, number, number];

export interface Shadow {
  readonly x: number;
  readonly y: number;
  readonly blur: number;
  readonly color: string;
}

export interface Palette {
  /** Triplet used for translucent ink (hover fills, scrollbar). */
  readonly ink: Rgb;
  /** Triplet behind the glass dock and pills. */
  readonly glass: Rgb;
  readonly bg: string;
  readonly panel: string;
  readonly tile: string;
  readonly tileHi: string;
  readonly text: string;
  readonly soft: string;
  readonly muted: string;
  readonly dim: string;
  readonly faint: string;
  readonly line: string;
  readonly lineHi: string;
  readonly primary: string;
  readonly onPrimary: string;
  readonly good: string;
  readonly warn: string;
  readonly danger: string;
  readonly raise: Shadow;
}

export const dark: Palette = {
  ink: [255, 255, 255],
  glass: [26, 26, 28],
  bg: '#0a0a0b',
  panel: '#161618',
  tile: 'rgba(255, 255, 255, 0.035)',
  tileHi: 'rgba(255, 255, 255, 0.06)',
  text: '#ece9e4',
  soft: '#bebab3',
  muted: '#a9a59d',
  dim: '#8f8c87',
  faint: '#6f6c68',
  line: 'rgba(255, 255, 255, 0.08)',
  lineHi: 'rgba(255, 255, 255, 0.16)',
  primary: '#f3f1ec',
  onPrimary: '#0a0a0b',
  good: '#9fd6b0',
  warn: '#e3a58b',
  danger: '#9f3939',
  raise: { x: 0, y: 18, blur: 40, color: '#0007' },
};

/** Overrides only what proto.css overrides for light; danger is shared. */
export const light: Palette = {
  ...dark,
  ink: [20, 18, 14],
  glass: [255, 255, 255],
  bg: '#f4f2ee',
  panel: '#ffffff',
  tile: '#ffffff',
  tileHi: '#ffffff',
  text: '#1b1a18',
  soft: '#4a4741',
  muted: '#5e5a53',
  dim: '#6b675f',
  faint: '#9a958c',
  line: '#0000001a',
  lineHi: '#00000029',
  primary: '#17171a',
  onPrimary: '#f6f4ef',
  good: '#2f7a4a',
  warn: '#b4572f',
  raise: { x: 0, y: 18, blur: 40, color: '#00000024' },
};

export const colors = { dark, light } as const;

/** Note tints as RGB triplets; set only from a note's menu, never loud. */
export const tints = {
  sand: [200, 180, 138],
  sage: [150, 178, 146],
  slate: [140, 162, 186],
  clay: [196, 152, 130],
  mist: [166, 160, 190],
} as const satisfies Record<string, Rgb>;

export type TintName = keyof typeof tints;

/** Alpha of a tint on a note card, per theme (proto.css `.note[data-tint]`). */
export const tintAlpha = {
  dark: { fill: 0.11, border: 0.24, borderHover: 0.38 },
  light: { fill: 0.2, border: 0.35, borderHover: 0.38 },
} as const;

export const spacing = { s1: 4, s2: 8, s3: 12, s4: 16, s5: 24, s6: 32, s7: 48, s8: 64 } as const;

export const radii = { r1: 6, r2: 10, r3: 14, pill: 999 } as const;

export const motion = {
  /** Things appearing. */
  ease: 'cubic-bezier(.2,.75,.15,1)',
  /** Things hiding. */
  easeOut: 'cubic-bezier(.4,0,1,1)',
  /** ms. Hide faster than show. */
  in: 220,
  out: 140,
} as const;

export const typography = {
  sans: "Geist, 'Segoe UI', system-ui, sans-serif",
  mono: "'Geist Mono', ui-monospace, 'Cascadia Mono', Consolas, monospace",
  /** Base size in px. */
  base: 14,
  /** Sizes in px, keyed by the value used in the prototype. */
  size: {
    s11: 11,
    s12: 12,
    s13: 13,
    s135: 13.5,
    s14: 14,
    s15: 15,
    s20: 20,
    s28: 28,
    s32: 32,
  },
  weight: { regular: 400, medium: 500, semibold: 600 },
  /** Letter-spacing in em. */
  tracking: { heading: -0.035, label: 0.01 },
} as const;

/**
 * Viewport widths (px) where the web layouts step down. CSS cannot read these: the `max-width`
 * queries in apps/web `styles.narrow*.css` repeat them and a test keeps both in step.
 * Phone is up to `phone`; the dock loses its labels up to `dock`; the search pill becomes an icon up
 * to `corner`; `compact` is split screen and tablet. 1024 and wider never changes.
 */
export const breakpoints = { phone: 599, dock: 719, corner: 899, compact: 1023 } as const;
