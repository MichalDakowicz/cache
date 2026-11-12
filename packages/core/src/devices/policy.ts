import { effectiveIntervalDays } from './usage';

export type Policy = 'none' | 'password' | 'biometric';
export type IntervalDays = 1 | 3 | 7 | 14;
/** 'automatic' follows how often this device is used; stored as NULL on the server. */
export type IntervalSetting = 'automatic' | IntervalDays;

export const POLICIES: readonly Policy[] = ['none', 'password', 'biometric'];
export const INTERVAL_DAYS: readonly IntervalDays[] = [1, 3, 7, 14];

/** 0 = Never. */
export type LockAfterMinutes = 0 | 5 | 15 | 60;
export type SecretsOpenMinutes = 1 | 5 | 15;
export type ClipboardClearSeconds = 15 | 30 | 60;
/** 0 = Never. */
export type OfflineLimitDays = 0 | 3 | 7 | 14;

export const LOCK_AFTER_MINUTES: readonly LockAfterMinutes[] = [5, 15, 60, 0];
export const SECRETS_OPEN_MINUTES: readonly SecretsOpenMinutes[] = [1, 5, 15];
export const CLIPBOARD_CLEAR_SECONDS: readonly ClipboardClearSeconds[] = [15, 30, 60];
export const OFFLINE_LIMIT_DAYS: readonly OfflineLimitDays[] = [3, 7, 14, 0];

/** What one device asks for, and how long it keeps things open, copied or offline. */
export interface DevicePolicy {
  open: Policy;
  secrets: Policy;
  passwordIntervalDays: IntervalSetting;
  lockAfterMinutes: LockAfterMinutes;
  secretsOpenMinutes: SecretsOpenMinutes;
  clipboardClearSeconds: ClipboardClearSeconds;
  offlineLimitDays: OfflineLimitDays;
}

export const DEFAULT_POLICY: DevicePolicy = {
  open: 'password',
  secrets: 'password',
  passwordIntervalDays: 'automatic',
  lockAfterMinutes: 15,
  secretsOpenMinutes: 5,
  clipboardClearSeconds: 30,
  offlineLimitDays: 7,
};

/** The settings the device itself decides: the server mirrors them but never overrules them. */
export const DEVICE_OWNED = [
  'passwordIntervalDays',
  'lockAfterMinutes',
  'secretsOpenMinutes',
  'clipboardClearSeconds',
  'offlineLimitDays',
] as const satisfies readonly (keyof DevicePolicy)[];
export type DeviceOwned = Pick<DevicePolicy, (typeof DEVICE_OWNED)[number]>;

export const ownedOf = (p: DevicePolicy): DeviceOwned => ({
  passwordIntervalDays: p.passwordIntervalDays,
  lockAfterMinutes: p.lockAfterMinutes,
  secretsOpenMinutes: p.secretsOpenMinutes,
  clipboardClearSeconds: p.clipboardClearSeconds,
  offlineLimitDays: p.offlineLimitDays,
});

/** What the server must be told so its row matches the device; null when it already does. */
export function ownedPatch(server: DevicePolicy, device: DeviceOwned): Partial<DeviceOwned> | null {
  const patch: Record<string, unknown> = {};
  for (const key of DEVICE_OWNED) if (server[key] !== device[key]) patch[key] = device[key];
  return Object.keys(patch).length > 0 ? (patch as Partial<DeviceOwned>) : null;
}

const DAY_MS = 86_400_000;

export function passwordDue(
  lastPasswordAt: number | null,
  intervalDays: number,
  now: number,
): boolean {
  // a timestamp from the future (clock moved back) cannot be trusted either
  return (
    lastPasswordAt === null || lastPasswordAt > now || now - lastPasswordAt >= intervalDays * DAY_MS
  );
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
