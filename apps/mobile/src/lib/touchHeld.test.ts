import { describe, expect, it, vi } from 'vitest';
import { createTouchHeld } from './touchHeld';

describe('a finger on the screen', () => {
  it('is held from the first touch to the last release, and says so once each way', () => {
    const t = createTouchHeld();
    const on = vi.fn();
    t.subscribe(on);
    t.down(1);
    t.down(2);
    expect(t.held()).toBe(true);
    t.up(1);
    expect(t.held()).toBe(true);
    t.up(0);
    expect(t.held()).toBe(false);
    expect(on).toHaveBeenCalledTimes(2);
  });

  it('lets go when a gesture is cancelled', () => {
    const t = createTouchHeld();
    t.down(1);
    t.clear();
    expect(t.held()).toBe(false);
  });
});
