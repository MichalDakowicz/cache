import {
  getClient,
  localPolicy,
  ownedOf,
  ownedPatch,
  savePolicy,
  setDevicePolicy,
  type DevicePolicy,
} from '@cache/core';
import { verifyBiometric } from '../../native/biometric';
import { keyValue } from '../../native/storage';
import { forgetSecrets } from '../secrets/forget';
import { lockSecrets } from '../secrets/session';
import { currentPolicy, deviceStore } from './deviceState';

/**
 * The password interval and the durations are decided on this phone. A server without their
 * migration may hold another value or refuse a new one; the local choice stays and is pushed when
 * it can be.
 */
export function reconcile(id: string, server: DevicePolicy): DevicePolicy {
  const local = localPolicy(keyValue);
  const owned = ownedOf(local);
  const policy = { ...server, ...owned };
  savePolicy(keyValue, policy);
  // the server holds another rule for secrets than this phone knew: the kept key goes with the old one
  if (policy.secrets !== local.secrets) forgetSecrets();
  const stale = ownedPatch(server, owned);
  if (stale) void setDevicePolicy(getClient(), id, stale).catch(() => {});
  return policy;
}

/** Changes this phone's policy. Choosing the fingerprint has Android confirm it once first. */
export async function changePolicy(patch: Partial<DevicePolicy>): Promise<boolean> {
  const id = deviceStore.get().deviceId;
  if (!id) return false;
  const wantsBiometric = patch.open === 'biometric' || patch.secrets === 'biometric';
  const before = currentPolicy();
  const already = before.open === 'biometric' || before.secrets === 'biometric';
  if (wantsBiometric && !already && !(await verifyBiometric())) return false;
  if (patch.secrets && patch.secrets !== before.secrets) lockSecrets();
  const next = { ...before, ...patch };
  deviceStore.set({ policy: next });
  savePolicy(keyValue, next);
  try {
    const saved = await setDevicePolicy(getClient(), id, patch);
    const kept = { ...saved, ...ownedOf(next) };
    savePolicy(keyValue, kept);
    deviceStore.set({ policy: kept });
    return true;
  } catch {
    // an unmigrated server refuses new values: the phone keeps its own choice
    const kept = { ...before, ...ownedOf(next) };
    savePolicy(keyValue, kept);
    deviceStore.set({ policy: kept });
    return patch.open === undefined && patch.secrets === undefined;
  }
}
