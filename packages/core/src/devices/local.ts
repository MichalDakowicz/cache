import {
  CLIPBOARD_CLEAR_SECONDS,
  DEFAULT_POLICY,
  INTERVAL_DAYS,
  LOCK_AFTER_MINUTES,
  OFFLINE_LIMIT_DAYS,
  POLICIES,
  SECRETS_OPEN_MINUTES,
  type DevicePolicy,
  type IntervalSetting,
} from './policy';

export type DeviceStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const DEVICE_ID_KEY = 'cache-device-id';
const ID_KEY = DEVICE_ID_KEY;
const PASSWORD_AT_KEY = 'cache-password-at';
const POLICY_KEY = 'cache-device-policy';
const OPEN_DAYS_KEY = 'cache-open-days';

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
        ['automatic', ...INTERVAL_DAYS] as readonly IntervalSetting[],
        DEFAULT_POLICY.passwordIntervalDays,
      ),
      lockAfterMinutes: pick(
        raw.lockAfterMinutes,
        LOCK_AFTER_MINUTES,
        DEFAULT_POLICY.lockAfterMinutes,
      ),
      secretsOpenMinutes: pick(
        raw.secretsOpenMinutes,
        SECRETS_OPEN_MINUTES,
        DEFAULT_POLICY.secretsOpenMinutes,
      ),
      clipboardClearSeconds: pick(
        raw.clipboardClearSeconds,
        CLIPBOARD_CLEAR_SECONDS,
        DEFAULT_POLICY.clipboardClearSeconds,
      ),
      offlineLimitDays: pick(
        raw.offlineLimitDays,
        OFFLINE_LIMIT_DAYS,
        DEFAULT_POLICY.offlineLimitDays,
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
  [ID_KEY, PASSWORD_AT_KEY, POLICY_KEY, OPEN_DAYS_KEY].forEach((key) => write(s, key, null));
}

export function localOpenDays(s: DeviceStorage): string[] {
  try {
    const raw: unknown = JSON.parse(read(s, OPEN_DAYS_KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter((d): d is string => typeof d === 'string') : [];
  } catch {
    return [];
  }
}
export const saveOpenDays = (s: DeviceStorage, days: string[]): void =>
  write(s, OPEN_DAYS_KEY, JSON.stringify(days));
