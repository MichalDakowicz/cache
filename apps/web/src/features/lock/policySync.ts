import type { DevicePolicy } from '@cache/core';

const same = (a: DevicePolicy, b: DevicePolicy): boolean =>
  a.open === b.open && a.secrets === b.secrets && a.passwordIntervalDays === b.passwordIntervalDays;

/**
 * Another tab saved a policy this tab has not seen. Returns the policy to adopt (null when
 * nothing changed); a changed secrets policy locks secrets here, quietly: the tab that made the
 * change already told the others.
 */
export function adoptSavedPolicy(
  inMemory: DevicePolicy,
  saved: DevicePolicy,
  lockQuietly: () => void,
): DevicePolicy | null {
  if (same(inMemory, saved)) return null;
  if (inMemory.secrets !== saved.secrets) lockQuietly();
  return saved;
}
