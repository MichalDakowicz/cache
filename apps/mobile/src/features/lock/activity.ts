import { keyValue } from '../../native/storage';

const KEY = 'cache-last-activity';

/** When Cache was last in front of the user (ms since epoch); null when unknown. */
export function lastActivity(): number | null {
  const n = Number(keyValue.getItem(KEY));
  return Number.isFinite(n) && n > 0 ? n : null;
}

export const recordActivity = (now: number): void => keyValue.setItem(KEY, String(now));
