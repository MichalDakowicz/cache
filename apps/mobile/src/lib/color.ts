export type Rgb = [number, number, number];

/** `#rrggbb`, `rgb(r,g,b)` or `rgba(r,g,b,a)` as channels and alpha; null for anything else. */
export function parseColor(text: string): { rgb: Rgb; alpha: number } | null {
  const hex = /^#([0-9a-f]{6})$/i.exec(text.trim());
  if (hex?.[1]) {
    const n = parseInt(hex[1], 16);
    return { rgb: [(n >> 16) & 255, (n >> 8) & 255, n & 255], alpha: 1 };
  }
  const fn = /^rgba?\(([^)]+)\)$/i.exec(text.trim());
  if (!fn?.[1]) return null;
  const parts = fn[1].split(',').map((p) => Number(p.trim()));
  const [r, g, b, a = 1] = parts;
  if (r === undefined || g === undefined || b === undefined || parts.some(Number.isNaN))
    return null;
  return { rgb: [r, g, b], alpha: a };
}

/** What `top` looks like once drawn over the opaque `under`: the card's real colour. */
export function flatten(top: string, under: string): Rgb | null {
  const t = parseColor(top);
  const u = parseColor(under);
  if (!t || !u) return null;
  const mix = (i: 0 | 1 | 2) => Math.round(t.rgb[i] * t.alpha + u.rgb[i] * (1 - t.alpha));
  return [mix(0), mix(1), mix(2)];
}

/** A colour at an opacity as `rgba(...)`; the text itself when it is not a colour we can read. */
export function withOpacity(color: string, alpha: number): string {
  const parsed = parseColor(color);
  if (!parsed) return color;
  const [r, g, b] = parsed.rgb;
  return `rgba(${r},${g},${b},${alpha})`;
}
