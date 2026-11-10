import { describe, expect, it } from 'vitest';
import { buildCss } from './css.js';
import { native } from './native.js';
import { colors, motion, radii, spacing, tints } from './tokens.js';

describe('tokens', () => {
  it('keeps the 4px spacing scale and radii', () => {
    expect(Object.values(spacing)).toEqual([4, 8, 12, 16, 24, 32, 48, 64]);
    expect(Object.values(radii)).toEqual([6, 10, 14, 999]);
  });
  it('hides faster than it shows', () => {
    expect(motion.out).toBeLessThan(motion.in);
  });
  it('has five tints', () => {
    expect(Object.keys(tints)).toEqual(['sand', 'sage', 'slate', 'clay', 'mist']);
  });
  it('emits light and dark css', () => {
    const css = buildCss();
    expect(css).toContain('--bg:#0a0a0b');
    expect(css).toContain('--bg:#f4f2ee');
    expect(css).toContain('prefers-color-scheme:light');
    expect(css).toContain(':root[data-theme=dark]');
    expect(css).toContain('--ease:cubic-bezier(.2,.75,.15,1)');
  });
  it('emits a native object', () => {
    expect(native.colors.dark.bg).toBe(colors.dark.bg);
    expect(native.tints.sand).toBe('rgb(200,180,138)');
  });
});
