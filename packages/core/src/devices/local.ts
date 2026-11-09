import { DEFAULT_POLICY, INTERVAL_DAYS, POLICIES, type DevicePolicy } from './policy';

export type DeviceStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const ID_KEY = 'cache-device-id';
const PASSWORD_AT_KEY = 'cache-password-at';
const POLICY_KEY = 'cache-device-policy';

function read(storage: DeviceStorage, key: string): string | null {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function write(storage: DeviceStorage, key: string, value: string | null): void {
  try {
    if (value === null) storage.removeItem(key);
    else storage.setItem(key, value);
  } catch {
    /* private mode: this session just forgets */
  }
}

export const localDeviceId = (s: DeviceStorage): string | null => read(s, ID_KEY);
export const saveDeviceId = (s: DeviceStorage, id: string): void => write(s, ID_KEY, id);

export function localPasswordAt(s: DeviceStorage): number | null {
  const n = Number(read(s, PASSWORD_AT_KEY));
  return Number.isFinite(n) && n > 0 ? n : null;
}
export const savePasswordAt = (s: DeviceStorage, at: number): void =>
  write(s, PASSWORD_AT_KEY, String(at));

/** The last known policy, so Cache can lock itself before the server has answered. */
export function localPolicy(s: DeviceStorage): DevicePolicy {
  try {
    const raw = JSON.parse(read(s, POLICY_KEY) ?? '') as Partial<DevicePolicy>;
    const pick = <T>(value: unknown, allowed: readonly T[], fallback: T): T =>
      allowed.includes(value as T) ? (value as T) : fallback;
    return {
      open: pick(raw.open, POLICIES, DEFAULT_POLICY.open),
      secrets: pick(raw.secrets, POLICIES, DEFAULT_POLICY.secrets),
      passwordIntervalDays: pick(
        raw.passwordIntervalDays,
        INTERVAL_DAYS,
        DEFAULT_POLICY.passwordIntervalDays,
      ),
    };
  } catch {
    return DEFAULT_POLICY;
  }
}
export const savePolicy = (s: DeviceStorage, p: DevicePolicy): void =>
  write(s, POLICY_KEY, JSON.stringify(p));

/** Forget this device: after it was signed out remotely or disconnected. */
export function forgetDevice(s: DeviceStorage): void {
  [ID_KEY, PASSWORD_AT_KEY, POLICY_KEY].forEach((key) => write(s, key, null));
}
