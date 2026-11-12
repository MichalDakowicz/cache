import {
  ownedOf,
  ownedPatch,
  savePolicy,
  setDevicePolicy,
  getClient,
  localPolicy,
  type DevicePolicy,
} from '@cache/core';
import { enrolBiometric, hasBiometricCredential } from './biometric';
import { forgetDeviceKey } from './deviceKey';
import { currentPolicy, deviceState, setDeviceState } from './deviceState';
import { lockSecrets } from './secretsSession';

/**
 * The password interval and the durations are decided on this device. A server without their
 * migration may hold another value or refuse a new one; the local choice stays and is pushed when
 * it can be.
 */
export function reconcile(id: string, server: DevicePolicy): DevicePolicy {
  const saved = localPolicy(localStorage);
  const owned = ownedOf(saved);
  const policy = { ...server, ...owned };
  // compared with what is saved, so a change another tab already made does not lock this one again
  if (policy.secrets !== saved.secrets) lockSecrets(false);
  if (policy.secrets === 'password' && saved.secrets !== 'password') void forgetDeviceKey();
  savePolicy(localStorage, policy);
  const stale = ownedPatch(server, owned);
  if (stale) void setDevicePolicy(getClient(), id, stale).catch(() => {});
  return policy;
}

/** Changes this device's policy. Choosing biometrics enrols the authenticator first. */
export async function changePolicy(patch: Partial<DevicePolicy>): Promise<boolean> {
  const id = deviceState().deviceId;
  if (!id) return false;
  const wantsBiometric = patch.open === 'biometric' || patch.secrets === 'biometric';
  if (wantsBiometric && !hasBiometricCredential() && !(await enrolBiometric())) return false;
  const before = currentPolicy();
  const next = { ...before, ...patch };
  // a session opened under the old policy must not outlive it
  if (next.secrets !== before.secrets) lockSecrets();
  setDeviceState({ policy: next, biometric: hasBiometricCredential() });
  savePolicy(localStorage, next);
  if (patch.secrets === 'password') await forgetDeviceKey();
  try {
    const saved = await setDevicePolicy(getClient(), id, patch);
    const kept = { ...saved, ...ownedOf(next) };
    savePolicy(localStorage, kept);
    setDeviceState({ policy: kept });
    return true;
  } catch {
    // an unmigrated server refuses new values: the device keeps its own choice
    const kept = { ...before, ...ownedOf(next) };
    savePolicy(localStorage, kept);
    setDeviceState({ policy: kept });
    return patch.open === undefined && patch.secrets === undefined;
  }
}
