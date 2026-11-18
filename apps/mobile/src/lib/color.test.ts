import { describe, expect, it } from 'vitest';
import { flatten, parseColor, withOpacity } from './color';

describe('parseColor', () => {
  it('reads hex, rgb and rgba', () => {
    expect(parseColor('#0a0a0b')).toEqual({ rgb: [10, 10, 11], alpha: 1 });
    expect(parseColor('rgb(1, 2, 3)')).toEqual({ rgb: [1, 2, 3], alpha: 1 });
    expect(parseColor('rgba(255, 255, 255, 0.035)')).toEqual({
      rgb: [255, 255, 255],
      alpha: 0.035,
    });
    expect(parseColor('red')).toBeNull();
  });
});

describe('flatten', () => {
  it('lays a translucent card colour over the background', () => {
    expect(flatten('rgba(255, 255, 255, 0.035)', '#0a0a0b')).toEqual([19, 19, 20]);
    expect(flatten('#ffffff', '#f4f2ee')).toEqual([255, 255, 255]);
    expect(flatten('rgba(0,0,0,0)', '#f4f2ee')).toEqual([244, 242, 238]);
  });
});

describe('withOpacity', () => {
  it('puts a colour at an opacity and leaves an unreadable one alone', () => {
    expect(withOpacity('#e3a58b', 0.09)).toBe('rgba(227,165,139,0.09)');
    expect(withOpacity('rgb(1, 2, 3)', 0.5)).toBe('rgba(1,2,3,0.5)');
    expect(withOpacity('red', 0.5)).toBe('red');
  });
});
