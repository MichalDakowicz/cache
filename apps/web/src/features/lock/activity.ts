import { shouldWriteActivity } from '@cache/core';

type ActivityStorage = Pick<Storage, 'getItem' | 'setItem'>;

const KEY = 'cache-last-activity';
const CHECK_KEY = 'cache-last-check';
let lastWritten = 0;

function read(storage: ActivityStorage, key: string): number | null {
  try {
    const n = Number(storage.getItem(key));
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

/** When any Cache tab of this browser last saw the user (ms since epoch); null when unknown. */
export const lastActivity = (storage: ActivityStorage): number | null => read(storage, KEY);

/** When any Cache tab of this browser last ran its idle check; null when unknown. */
export const lastCheck = (storage: ActivityStorage): number | null => read(storage, CHECK_KEY);

export function recordCheck(storage: ActivityStorage, now: number): void {
  try {
    storage.setItem(CHECK_KEY, String(now));
  } catch {
    /* without it a wake-up is judged by the activity time alone */
  }
}

/** Shares "the user is here" with the other tabs, without writing on every pointer move. */
export function recordActivity(storage: ActivityStorage, now: number, force = false): void {
  if (!force && !shouldWriteActivity(now, lastWritten)) return;
  lastWritten = now;
  try {
    storage.setItem(KEY, String(now));
  } catch {
    /* without it this tab only judges by itself */
  }
}
