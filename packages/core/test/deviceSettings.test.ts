import { describe, expect, it } from 'vitest';
import {
  DEFAULT_POLICY,
  localPolicy,
  offlineLimitPassed,
  ownedOf,
  ownedPatch,
  recordContact,
  savePolicy,
  toColumns,
} from '../src/devices';

const memory = () => {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
};
const DAY = 86_400_000;
const NOW = Date.UTC(2026, 10, 11, 12);

describe('the per-device settings', () => {
  it('default to 15 minutes, 5 minutes, 30 seconds and a week', () => {
    expect(DEFAULT_POLICY).toMatchObject({
      lockAfterMinutes: 15,
      secretsOpenMinutes: 5,
      clipboardClearSeconds: 30,
      offlineLimitDays: 7,
    });
  });

  it('round-trip on the device, and an older saved policy gets the defaults', () => {
    const s = memory();
    const p = {
      ...DEFAULT_POLICY,
      lockAfterMinutes: 0,
      secretsOpenMinutes: 15,
      clipboardClearSeconds: 60,
      offlineLimitDays: 0,
    } as const;
    savePolicy(s, p);
    expect(localPolicy(s)).toEqual(p);
    s.setItem('cache-device-policy', '{"open":"none","secrets":"none","passwordIntervalDays":3}');
    expect(localPolicy(s)).toEqual({
      ...DEFAULT_POLICY,
      open: 'none',
      secrets: 'none',
      passwordIntervalDays: 3,
    });
  });

  it('each value is checked on its own: a bad one falls back, the rest stay', () => {
    const s = memory();
    s.setItem(
      'cache-device-policy',
      '{"open":"none","lockAfterMinutes":7,"secretsOpenMinutes":1,"clipboardClearSeconds":"x","offlineLimitDays":14}',
    );
    expect(localPolicy(s)).toMatchObject({
      open: 'none',
      lockAfterMinutes: 15,
      secretsOpenMinutes: 1,
      clipboardClearSeconds: 30,
      offlineLimitDays: 14,
    });
  });

  it('map to the device row columns, 0 staying 0 for Never', () => {
    expect(
      toColumns({
        lockAfterMinutes: 0,
        secretsOpenMinutes: 1,
        clipboardClearSeconds: 15,
        offlineLimitDays: 0,
      }),
    ).toEqual({
      lock_after_minutes: 0,
      secrets_open_minutes: 1,
      clipboard_clear_seconds: 15,
      offline_limit_days: 0,
    });
    expect(toColumns({})).toEqual({});
  });

  it('tells the server only what differs from the device', () => {
    const device = { ...ownedOf(DEFAULT_POLICY), offlineLimitDays: 3 as const };
    expect(ownedPatch(DEFAULT_POLICY, ownedOf(DEFAULT_POLICY))).toBeNull();
    expect(ownedPatch(DEFAULT_POLICY, device)).toEqual({ offlineLimitDays: 3 });
  });
});

describe('the offline limit follows the setting', () => {
  it('passes after the chosen days, and Never never passes', () => {
    const s = memory();
    recordContact(s, NOW - 3 * DAY);
    expect(offlineLimitPassed(s, NOW, 3)).toBe(true);
    expect(offlineLimitPassed(s, NOW, 7)).toBe(false);
    expect(offlineLimitPassed(s, NOW, 0)).toBe(false);
    expect(offlineLimitPassed(memory(), NOW, 0)).toBe(false);
  });
});
