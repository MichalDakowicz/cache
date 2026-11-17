import type { DevicePolicy, Policy } from '@cache/core';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export function lastSeenLabel(lastSeen: number | null, now: number): string {
  if (lastSeen === null) return 'never';
  const age = Math.max(0, now - lastSeen);
  if (age < 2 * MINUTE) return 'now';
  if (age < HOUR) return `${Math.floor(age / MINUTE)} min ago`;
  if (age < DAY) return `${Math.floor(age / HOUR)}h ago`;
  if (age < 2 * DAY) return 'yesterday';
  return `${Math.floor(age / DAY)} days ago`;
}

/** The pickers' names for the policies: the biometric one is the fingerprint, as drawn. */
export const policyLabel = (policy: Policy): string =>
  policy === 'none' ? 'Nothing' : policy === 'password' ? 'Password' : 'Fingerprint';

const OPEN: Record<Policy, string> = {
  none: 'Opens without asking',
  password: 'Password to open',
  biometric: 'Fingerprint to open',
};

const SECRETS: Record<Policy, string> = {
  none: 'nothing for secrets',
  password: 'password for secrets',
  biometric: 'fingerprint for secrets',
};

/** "Opens without asking · password for secrets · 2h ago" */
export function deviceSummary(policy: DevicePolicy, seen: string): string {
  return [OPEN[policy.open], SECRETS[policy.secrets], seen].join(' · ');
}
