import { colors, motion, radii, spacing, tintAlpha, tints, typography } from './tokens.js';
import type { Palette, Shadow } from './tokens.js';

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const triplet = (t: readonly number[]) => t.join(' ');
const shadow = (s: Shadow) => `${s.x}px ${s.y}px ${s.blur}px ${s.color}`;

function paletteVars(p: Palette): string[] {
  return Object.entries(p).map(([k, v]) => {
    if (k === 'ink' || k === 'glass') return `--${k}:${triplet(v as readonly number[])}`;
    if (k === 'raise') return `--raise:${shadow(v as Shadow)}`;
    return `--${kebab(k)}:${v as string}`;
  });
}

const tintVars = (a: { fill: number; border: number; borderHover: number }) => [
  `--tint-fill:${a.fill}`,
  `--tint-border:${a.border}`,
  `--tint-border-hover:${a.borderHover}`,
];

const block = (selector: string, vars: string[], indent = '') =>
  `${indent}${selector}{\n${vars.map((v) => `${indent}  ${v};`).join('\n')}\n${indent}}`;

const shared = [
  ...Object.entries(spacing).map(([k, v]) => `--${k}:${v}px`),
  ...Object.entries(radii).map(([k, v]) => `--${k}:${v}px`),
  `--ease:${motion.ease}`,
  `--ease-out:${motion.easeOut}`,
  `--in:${motion.in}ms`,
  `--out:${motion.out}ms`,
  `--mono:${typography.mono}`,
  `--sans:${typography.sans}`,
  ...Object.entries(tints).map(([k, v]) => `--t-${k}:${triplet(v)}`),
];

/** Dark is the default; light follows the OS unless [data-theme] says otherwise. */
export function buildCss(): string {
  const darkVars = ['color-scheme:dark', ...paletteVars(colors.dark), ...tintVars(tintAlpha.dark)];
  const lightVars = [
    'color-scheme:light',
    ...paletteVars(colors.light),
    ...tintVars(tintAlpha.light),
  ];
  return [
    '/* Generated from src/tokens.ts. Do not edit. */',
    block(':root', [...darkVars, ...shared]),
    '@media (prefers-color-scheme:light){\n' +
      block(':root:not([data-theme])', lightVars, '  ') +
      '\n}',
    block(':root[data-theme=light]', lightVars),
    block(':root[data-theme=dark]', darkVars),
    '',
  ].join('\n');
}
