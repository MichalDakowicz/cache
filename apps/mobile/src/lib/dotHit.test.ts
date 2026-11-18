import { describe, expect, it } from 'vitest';
import { DOCK_HEIGHT, DOT_HIT_SLOP, DOT_HIT_WIDTH, ITEM_PADDING, DOCK_PADDING } from './dotHit';

describe('the dot tap area', () => {
  it('is at least 48 dp wide and tall', () => {
    expect(DOT_HIT_WIDTH + DOT_HIT_SLOP.right).toBeGreaterThanOrEqual(48);
    expect(DOCK_HEIGHT).toBeGreaterThanOrEqual(48);
  });

  it('stays inside the padding right of the last label', () => {
    expect(DOT_HIT_WIDTH).toBeLessThanOrEqual(ITEM_PADDING + DOCK_PADDING);
  });
});
