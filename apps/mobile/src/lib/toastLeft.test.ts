import { describe, expect, it } from 'vitest';
import { toastLeft } from './toastLeft';

describe('toastLeft', () => {
  it('gives a host that mounts late only what is left, so both hosts end together', () => {
    expect(toastLeft(3000, 3, 0)).toEqual({ ms: 3000, share: 1 });
    expect(toastLeft(3000, 3, 1500)).toEqual({ ms: 1500, share: 0.5 });
  });

  it('never goes below nothing or above the whole, even when the clock is set back', () => {
    expect(toastLeft(3000, 3, 4000)).toEqual({ ms: 0, share: 0 });
    expect(toastLeft(3000, 3, -9000)).toEqual({ ms: 3000, share: 1 });
  });
});
