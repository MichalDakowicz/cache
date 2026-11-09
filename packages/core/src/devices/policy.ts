import { effectiveIntervalDays } from './usage';

export type Policy = 'none' | 'password' | 'biometric';
export type IntervalDays = 1 | 3 | 7 | 14;
/** 'automatic' follows how often this device is used; stored as NULL on the server. */
export type IntervalSetting = 'automatic' | IntervalDays;

export const POLICIES: readonly Policy[] = ['none', 'password', 'biometric'];
export const INTERVAL_DAYS: readonly IntervalDays[] = [1, 3, 7, 14];

/** What one device asks for: to open Cache, to show secrets, and how often the password. */
export interface DevicePolicy {
  open: Policy;
  secrets: Policy;
  passwordIntervalDays: IntervalSetting;
}

export const DEFAULT_POLICY: DevicePolicy = {
  open: 'password',
  secrets: 'password',
  passwordIntervalDays: 'automatic',
};

/** A password typed this recently counts as the unlock: signing in must not lock straight away. */
export const FRESH_PASSWORD_MS = 60_000;

const DAY_MS = 86_400_000;

export function passwordDue(
  lastPasswordAt: number | null,
  intervalDays: number,
  now: number,
): boolean {
  return lastPasswordAt === null || now - lastPasswordAt >= intervalDays * DAY_MS;
}

export type OpenGate =
  { locked: false } | { locked: true; method: 'password' | 'biometric'; reask: boolean };

/**
 * What Cache asks for when it starts or the interval check runs. When the password is due, only
 * the password will do (`reask`); otherwise the open policy decides.
 */
export function openGate(input: {
  policy: DevicePolicy;
  lastPasswordAt: number | null;
  /** Calendar days this device was opened, for the automatic interval. */
  openDays: readonly string[];
  now: number;
}): OpenGate {
  const { policy, lastPasswordAt, now } = input;
  const interval = effectiveIntervalDays(policy.passwordIntervalDays, input.openDays, now);
  if (lastPasswordAt !== null && now - lastPasswordAt < FRESH_PASSWORD_MS) return { locked: false };
  if (passwordDue(lastPasswordAt, interval, now)) {
    return { locked: true, method: 'password', reask: true };
  }
  if (policy.open === 'none') return { locked: false };
  return { locked: true, method: policy.open, reask: false };
}

/** Lock now: a device that asks for nothing still needs something to unlock with. */
export function manualLockMethod(policy: DevicePolicy): 'password' | 'biometric' {
  return policy.open === 'biometric' ? 'biometric' : 'password';
}
