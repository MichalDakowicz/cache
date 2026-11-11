import { describe, expect, it, vi } from 'vitest';
import { hasOpenWork, holdOpenWork, onOpenWorkReleased } from './openWork';

describe('open work', () => {
  it('is open while anything holds it and tells when one is let go', () => {
    const released = vi.fn();
    const off = onOpenWorkReleased(released);
    const a = holdOpenWork();
    const b = holdOpenWork();
    expect(hasOpenWork()).toBe(true);
    a();
    expect(hasOpenWork()).toBe(true);
    b();
    expect(hasOpenWork()).toBe(false);
    expect(released).toHaveBeenCalledTimes(2);
    off();
  });

  it('counts a release once', () => {
    const a = holdOpenWork();
    const b = holdOpenWork();
    a();
    a();
    expect(hasOpenWork()).toBe(true);
    b();
    expect(hasOpenWork()).toBe(false);
  });
});
