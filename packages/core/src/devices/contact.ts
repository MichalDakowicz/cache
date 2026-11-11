type ContactStorage = Pick<Storage, 'getItem' | 'setItem'>;

const KEY = 'cache-last-contact';

/** How long this device may go without reaching the server before secrets ask for the password. */
export const OFFLINE_LIMIT_MS = 7 * 24 * 60 * 60 * 1000;

/** Notes the time of the last answer from the server. Only a timestamp is kept. */
export function recordContact(storage: ContactStorage, now: number = Date.now()): void {
  try {
    storage.setItem(KEY, String(now));
  } catch {
    /* without it the device asks for the password a little more often */
  }
}

function lastContact(storage: ContactStorage): number | null {
  try {
    const value = Number(storage.getItem(KEY));
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

/**
 * True when this device has been out of reach for longer than the limit, so the kept device key
 * is not used and secrets ask for the password. No record, or one in the future, counts as past.
 */
export function offlineLimitPassed(storage: ContactStorage, now: number = Date.now()): boolean {
  const last = lastContact(storage);
  return last === null || last > now || now - last >= OFFLINE_LIMIT_MS;
}
