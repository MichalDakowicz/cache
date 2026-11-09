import { effectiveIntervalDays, isUsedOften, type IntervalSetting } from '@cache/core';

export const INTERVAL_LABEL: Record<string, string> = {
  automatic: 'Automatic',
  1: 'Day',
  3: '3 days',
  7: 'Week',
  14: '2 weeks',
};

const BASE =
  "Like a phone: biometrics or nothing day to day, the password now and then so you don't forget it.";

const SPAN: Record<number, string> = { 1: 'day', 7: 'week', 14: '2 weeks' };
const span = (days: number): string => SPAN[days] ?? `${days} days`;

/** Which interval applies on this computer, and why. */
export function intervalHint(
  setting: IntervalSetting,
  openDays: readonly string[],
  now: number,
): string {
  if (setting !== 'automatic') return BASE;
  const days = effectiveIntervalDays(setting, openDays, now);
  const why = isUsedOften(openDays, now)
    ? 'you open Cache most days here'
    : "you don't open Cache every day here";
  return `${BASE} Every ${span(days)} on this computer: ${why}.`;
}
