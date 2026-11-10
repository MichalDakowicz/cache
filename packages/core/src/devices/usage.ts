import type { IntervalSetting } from './policy';

/** A device opened on at least this many of the last 14 days is "used often". */
export const OFTEN_MIN_DAYS = 8;
export const OFTEN_WINDOW_DAYS = 14;
const KEEP_DAYS = 30;

/** Automatic: how many days between password prompts. */
export const OFTEN_INTERVAL_DAYS = 14;
export const RARELY_INTERVAL_DAYS = 5;

/** Local calendar day, e.g. "2026-11-09". */
export function dayKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function lastDays(now: number, count: number): Set<string> {
  const keys = new Set<string>();
  for (let i = 0; i < count; i++) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    keys.add(dayKey(d));
  }
  return keys;
}

/** Adds today to the days this device was opened and drops anything older than 30 days. */
export function recordOpenDay(days: readonly string[], now: number): string[] {
  const keep = lastDays(now, KEEP_DAYS);
  return [...new Set([...days, dayKey(new Date(now))])].filter((d) => keep.has(d)).sort();
}

/** A brand new device has no history, so it counts as rarely used until it has some. */
export function isUsedOften(days: readonly string[], now: number): boolean {
  const window = lastDays(now, OFTEN_WINDOW_DAYS);
  return new Set(days.filter((d) => window.has(d))).size >= OFTEN_MIN_DAYS;
}

/** The interval in force: the manual choice, or the automatic one for how this device is used. */
export function effectiveIntervalDays(
  setting: IntervalSetting,
  days: readonly string[],
  now: number,
): number {
  if (setting !== 'automatic') return setting;
  return isUsedOften(days, now) ? OFTEN_INTERVAL_DAYS : RARELY_INTERVAL_DAYS;
}
