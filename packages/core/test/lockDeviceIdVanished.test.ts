import { describe, expect, it } from 'vitest';
import { deviceIdVanished } from '../src/lock/deviceIdVanished';

describe('deviceIdVanished', () => {
  it('is true when another tab forgot the id this tab still holds', () => {
    expect(deviceIdVanished('abc', null)).toBe(true);
  });
  it('is false on a first sign-in, where nothing was ever known', () => {
    expect(deviceIdVanished(null, null)).toBe(false);
  });
  it('is false while the id is still stored', () => {
    expect(deviceIdVanished('abc', 'abc')).toBe(false);
    expect(deviceIdVanished(null, 'abc')).toBe(false);
  });
});
