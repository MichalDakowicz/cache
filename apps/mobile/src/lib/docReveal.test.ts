import { describe, expect, it } from 'vitest';
import { revealOffset } from './docReveal';

describe('revealOffset', () => {
  it('leaves a box that is in view where it is', () => {
    expect(revealOffset(500, 100, 600, 300, 40)).toBeNull();
  });
  it('brings a box below or above the view to 40% of it', () => {
    expect(revealOffset(500, 100, 600, 900, 40)).toBeCloseTo(1060);
    expect(revealOffset(1000, 100, 600, -200, 40)).toBeCloseTo(460);
  });
  it('never scrolls above the top, and a box taller than the view only needs its top in view', () => {
    expect(revealOffset(10, 0, 600, -100, 40)).toBe(0);
    expect(revealOffset(0, 0, 600, 100, 2000)).toBeNull();
  });
});
