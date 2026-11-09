import { describe, expect, it } from 'vitest';
import {
  DEFAULT_POLICY,
  FRESH_PASSWORD_MS,
  deviceNameFromUserAgent,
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
const NOW = Date.UTC(2026, 10, 9, 12);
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
});

describe('openGate', () => {
  const recent = NOW - DAY / 2;
  const gate = (over: Partial<DevicePolicy>, last: number | null = recent) =>
    openGate({ policy: policy(over), lastPasswordAt: last, now: NOW });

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
  it('does not lock right after the password was typed', () => {
    expect(gate({ open: 'password' }, NOW - FRESH_PASSWORD_MS + 1)).toEqual({ locked: false });
    expect(gate({ open: 'password' }, NOW - FRESH_PASSWORD_MS)).toMatchObject({ locked: true });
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
