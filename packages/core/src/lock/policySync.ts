import type { DevicePolicy } from '../devices/policy';

const same = (a: DevicePolicy, b: DevicePolicy): boolean =>
  (Object.keys(a) as (keyof DevicePolicy)[]).every((key) => a[key] === b[key]) &&
  (Object.keys(b) as (keyof DevicePolicy)[]).every((key) => a[key] === b[key]);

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
