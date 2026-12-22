import { describe, expect, it } from 'vitest';
import { dockFit } from './dockFit';

describe('dockFit', () => {
  it('shows the names on ordinary phones', () => {
    expect(dockFit(360, 1)).toEqual({ width: 56, names: true });
    expect(dockFit(461, 1)).toEqual({ width: 68, names: true });
  });

  it('drops them where "Settings" would be cut: a narrow screen or large text', () => {
    expect(dockFit(320, 1).names).toBe(false);
    expect(dockFit(411, 1.3).names).toBe(false);
  });

  it('keeps six buttons on a 360 screen', () => {
    expect(dockFit(360, 1).width * 6 + 10).toBeLessThanOrEqual(360);
  });
});
