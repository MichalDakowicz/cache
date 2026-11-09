import type { IntervalDays } from '@cache/core';

const SPAN: Record<IntervalDays, string> = { 1: 'a day', 3: '3 days', 7: 'a week' };

/** Why the password is asked for even though this device uses biometrics or nothing. */
export function reaskText(days: IntervalDays, biometric: boolean): string {
  const base = `It's been ${SPAN[days]}. Type your password once`;
  return biometric ? `${base} — biometrics work again after.` : `${base}.`;
}
