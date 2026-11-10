import { describe, expect, it } from 'vitest';
import {
  DEFAULT_POLICY,
  OFTEN_MIN_DAYS,
  dayKey,
  deviceNameFromUserAgent,
  effectiveIntervalDays,
  isUsedOften,
  recordOpenDay,
  forgetDevice,
  localDeviceId,
  localPolicy,
  manualLockMethod,
  openGate,
  passwordDue,
  saveDeviceId,
  savePolicy,
  type DevicePolicy,
} from '../src/devices';

const DAY = 86_400_000;
const NOW = new Date(2026, 10, 9, 12).getTime();
const policy = (over: Partial<DevicePolicy> = {}): DevicePolicy => ({ ...DEFAULT_POLICY, ...over });

describe('passwordDue', () => {
  it('is due exactly at the interval, not before', () => {
    expect(passwordDue(NOW - 3 * DAY + 1, 3, NOW)).toBe(false);
    expect(passwordDue(NOW - 3 * DAY, 3, NOW)).toBe(true);
  });
  it('counts day and week intervals', () => {
    expect(passwordDue(NOW - DAY, 1, NOW)).toBe(true);
    expect(passwordDue(NOW - 6 * DAY, 7, NOW)).toBe(false);
    expect(passwordDue(NOW - 7 * DAY, 7, NOW)).toBe(true);
  });
  it('is due when the password was never recorded', () => {
    expect(passwordDue(null, 7, NOW)).toBe(true);
  });
  it('is due when the record is in the future', () => {
    expect(passwordDue(NOW + 1, 7, NOW)).toBe(true);
  });
});

describe('openGate', () => {
  const recent = NOW - DAY / 2;
  const gate = (over: Partial<DevicePolicy>, last: number | null = recent) =>
    openGate({
      policy: policy({ passwordIntervalDays: 3, ...over }),
      lastPasswordAt: last,
      openDays: [],
      now: NOW,
    });

  it('opens straight away on a trusted device', () => {
    expect(gate({ open: 'none' })).toEqual({ locked: false });
  });
  it('asks for the password under the password policy', () => {
    expect(gate({ open: 'password' })).toEqual({ locked: true, method: 'password', reask: false });
  });
  it('offers biometrics under the biometric policy', () => {
    expect(gate({ open: 'biometric' })).toEqual({
      locked: true,
      method: 'biometric',
      reask: false,
    });
  });
  it.each(['none', 'biometric'] as const)('re-asks the password when due on %s', (open) => {
    expect(gate({ open }, NOW - 3 * DAY)).toEqual({
      locked: true,
      method: 'password',
      reask: true,
    });
  });
  it('asks for the password when this device has no record of one', () => {
    expect(gate({ open: 'none' }, null)).toMatchObject({ locked: true, reask: true });
  });
  it('re-asks when the record is in the future', () => {
    expect(gate({ open: 'none' }, NOW + 1000)).toMatchObject({ locked: true, reask: true });
  });
  it('does not skip the lock for a password typed seconds ago elsewhere', () => {
    expect(gate({ open: 'password' }, NOW - 1000)).toMatchObject({ locked: true, reask: false });
  });
});

describe('manualLockMethod', () => {
  it('needs the password unless the device uses biometrics', () => {
    expect(manualLockMethod(policy({ open: 'none' }))).toBe('password');
    expect(manualLockMethod(policy({ open: 'password' }))).toBe('password');
    expect(manualLockMethod(policy({ open: 'biometric' }))).toBe('biometric');
  });
});

describe('deviceNameFromUserAgent', () => {
  it('names browser and system', () => {
    expect(
      deviceNameFromUserAgent(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:130.0) Gecko/20100101 Firefox/130.0',
      ),
    ).toBe('Firefox on Windows');
    expect(
      deviceNameFromUserAgent(
        'Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/120 Safari/537.36 Edg/120',
      ),
    ).toBe('Edge on Windows');
    expect(deviceNameFromUserAgent('Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile')).toBe(
      'Chrome on Android',
    );
  });
  it('falls back to something readable', () => {
    expect(deviceNameFromUserAgent('')).toBe('This browser');
  });
});

describe('local device state', () => {
  const memory = () => {
    const map = new Map<string, string>();
    return {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
    };
  };
  it('falls back to the defaults for missing or damaged policy', () => {
    const s = memory();
    expect(localPolicy(s)).toEqual(DEFAULT_POLICY);
    s.setItem('cache-device-policy', '{"open":"bogus","passwordIntervalDays":2}');
    expect(localPolicy(s)).toEqual(DEFAULT_POLICY);
  });
  it('round-trips a policy and forgets everything', () => {
    const s = memory();
    const p = policy({ open: 'none', secrets: 'biometric', passwordIntervalDays: 7 });
    savePolicy(s, p);
    saveDeviceId(s, 'abc');
    expect(localPolicy(s)).toEqual(p);
    forgetDevice(s);
    expect(localDeviceId(s)).toBeNull();
    expect(localPolicy(s)).toEqual(DEFAULT_POLICY);
  });
});

describe('used often or rarely', () => {
  const back = (n: number) => dayKey(new Date(2026, 10, 9 - n));
  const days = (offsets: number[]) => offsets.map(back);

  it('a new device with no history is rarely used', () => {
    expect(isUsedOften([], NOW)).toBe(false);
  });
  it('is often at 8 of the last 14 days, rarely at 7', () => {
    const eight = days([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(eight).toHaveLength(OFTEN_MIN_DAYS);
    expect(isUsedOften(eight, NOW)).toBe(true);
    expect(isUsedOften(eight.slice(1), NOW)).toBe(false);
  });
  it('counts only the last 14 days', () => {
    expect(isUsedOften(days([0, 1, 2, 3, 4, 5, 6, 14, 15, 16]), NOW)).toBe(false);
    expect(isUsedOften(days([0, 1, 2, 3, 4, 5, 6, 13]), NOW)).toBe(true);
  });
  it('counts a day once however often it was opened', () => {
    expect(isUsedOften(Array(10).fill(back(0)), NOW)).toBe(false);
  });
});

describe('recordOpenDay', () => {
  it('adds today once and keeps 30 days', () => {
    const old = [dayKey(new Date(2026, 9, 1)), dayKey(new Date(2026, 9, 20))];
    const once = recordOpenDay(old, NOW);
    expect(once).toEqual([dayKey(new Date(2026, 9, 20)), dayKey(new Date(NOW))]);
    expect(recordOpenDay(once, NOW)).toEqual(once);
  });
});

describe('effectiveIntervalDays', () => {
  const often = Array.from({ length: 9 }, (_, i) => dayKey(new Date(2026, 10, 9 - i)));
  it('automatic resolves to 14 on often-used and 5 on rarely-used devices', () => {
    expect(effectiveIntervalDays('automatic', often, NOW)).toBe(14);
    expect(effectiveIntervalDays('automatic', [], NOW)).toBe(5);
  });
  it('a manual choice overrides the usage', () => {
    expect(effectiveIntervalDays(1, often, NOW)).toBe(1);
    expect(effectiveIntervalDays(14, [], NOW)).toBe(14);
  });
  it('drives the gate: automatic rarely used re-asks after 5 days, often after 14', () => {
    const p = policy({ open: 'none', passwordIntervalDays: 'automatic' });
    const at = (ago: number, openDays: string[]) =>
      openGate({ policy: p, lastPasswordAt: NOW - ago * DAY, openDays, now: NOW });
    expect(at(4, [])).toEqual({ locked: false });
    expect(at(5, [])).toMatchObject({ locked: true, reask: true });
    expect(at(13, often)).toEqual({ locked: false });
    expect(at(14, often)).toMatchObject({ locked: true, reask: true });
  });
  it('defaults to automatic', () => {
    expect(DEFAULT_POLICY.passwordIntervalDays).toBe('automatic');
  });
});
