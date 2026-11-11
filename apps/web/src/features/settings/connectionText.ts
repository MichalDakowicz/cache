import { plural } from '../sync/dotState';
import { lastSeenLabel } from './deviceText';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export const shortDate = (when: number | string): string =>
  new Date(when).toLocaleDateString('en', { month: 'short', day: 'numeric' });

/** "just now", "5 min ago", "2h ago", "yesterday", then a date. */
export function syncedAgo(iso: string, now: number): string {
  const at = Date.parse(iso);
  const age = Math.max(0, now - at);
  if (age < MINUTE) return 'just now';
  if (age < 2 * MINUTE) return '1 min ago';
  if (age >= 2 * DAY) return shortDate(at);
  return lastSeenLabel(at, now);
}

interface Hint {
  /** When this device connected (ms), if known. */
  since: number | null;
  offline: boolean;
  lastSyncedAt: string | null;
  now: number;
}

/** "Connected since Nov 9 · synced just now"; offline: "… · last synced 5 min ago". */
export function connectionHint({ since, offline, lastSyncedAt, now }: Hint): string | undefined {
  const parts = [
    since !== null ? `Connected since ${shortDate(since)}` : null,
    lastSyncedAt ? `${offline ? 'last synced' : 'synced'} ${syncedAgo(lastSyncedAt, now)}` : null,
  ].filter((p): p is string => p !== null);
  if (!parts.length) return undefined;
  const text = parts.join(' · ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const KEEP_HINT = 'Removes the local copy. Your notes stay on the server.';

/** What the Disconnect row says: how many edits would be lost, or what it does. */
export const disconnectHint = (waiting: number): string =>
  waiting > 0 ? `${plural(waiting, 'edit')} waiting to sync` : KEEP_HINT;
