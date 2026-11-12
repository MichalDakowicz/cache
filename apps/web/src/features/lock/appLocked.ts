import type { LockState } from './lockStore';

const KEY = 'cache-app-locked';

type Locked = Extract<LockState, { phase: 'locked' }>;
/** What survives a reload of a locked app: the way to unlock and the idle setting. No secrets. */
export interface SavedLock {
  method: Locked['method'];
  idle?: number;
}

export function saveAppLocked(storage: Pick<Storage, 'setItem'>, lock: SavedLock): void {
  try {
    storage.setItem(KEY, JSON.stringify(lock));
  } catch {
    /* a lock that cannot be kept still holds in the open tabs */
  }
}

export function savedAppLock(storage: Pick<Storage, 'getItem'>): SavedLock | null {
  try {
    const raw = storage.getItem(KEY);
    if (raw === null) return null;
    const v = JSON.parse(raw) as { method?: unknown; idle?: unknown } | null;
    if (v?.method !== 'password' && v?.method !== 'biometric') return null;
    return typeof v.idle === 'number' && v.idle > 0
      ? { method: v.method, idle: v.idle }
      : { method: v.method };
  } catch {
    return null;
  }
}

export function clearAppLocked(storage: Pick<Storage, 'removeItem'>): void {
  try {
    storage.removeItem(KEY);
  } catch {
    /* nothing kept */
  }
}
