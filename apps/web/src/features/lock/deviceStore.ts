import { useSyncExternalStore } from 'react';
import {
  deviceNameFromUserAgent,
  forgetDevice,
  getClient,
  heartbeat,
  localDeviceId,
  localPasswordAt,
  localPolicy,
  registerDevice,
  revokeDevice,
  saveDeviceId,
  savePasswordAt,
  savePolicy,
  setDevicePolicy,
  type DevicePolicy,
} from '@cache/core';
import {
  biometricAvailable,
  enrolBiometric,
  forgetBiometricCredential,
  hasBiometricCredential,
} from './biometric';

const HEARTBEAT_MS = 60_000;

interface DeviceState {
  deviceId: string | null;
  policy: DevicePolicy;
  /** The authenticator exists and has been enrolled on this device. */
  biometric: boolean;
  /** The authenticator exists here; enrolling is possible. */
  biometricAvailable: boolean;
  /** When this device first signed in, from its own row. */
  createdAt: number | null;
}

let state: DeviceState = {
  deviceId: localDeviceId(localStorage),
  policy: localPolicy(localStorage),
  biometric: hasBiometricCredential(),
  biometricAvailable: false,
  createdAt: null,
};
const listeners = new Set<() => void>();

function set(patch: Partial<DeviceState>): void {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export const deviceState = (): DeviceState => state;
export const currentPolicy = (): DevicePolicy => state.policy;

export function useDeviceState(): DeviceState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    () => state,
  );
}

/** Leaves this device: forgets its identity, ends only this device's session, back to sign-in. */
async function leave(): Promise<void> {
  forgetDevice(localStorage);
  forgetBiometricCredential();
  try {
    await getClient().auth.signOut({ scope: 'local' });
  } finally {
    location.reload();
  }
}

export async function disconnectThisDevice(): Promise<void> {
  const id = state.deviceId;
  try {
    if (id) await revokeDevice(getClient(), id, Date.now());
  } catch {
    /* offline: the session still ends here */
  }
  await leave();
}

async function register(id: string): Promise<void> {
  const now = Date.now();
  const device = await registerDevice(getClient(), {
    id,
    name: deviceNameFromUserAgent(navigator.userAgent),
    now,
  });
  saveDeviceId(localStorage, id);
  if (localPasswordAt(localStorage) === null) savePasswordAt(localStorage, now);
  savePolicy(localStorage, device.policy);
  set({ deviceId: id, policy: device.policy, createdAt: device.createdAt });
}

/** Registers on first sign-in, then keeps last_seen fresh and checks for a remote sign-out. */
let inflight: Promise<void> | null = null;
function sync(): Promise<void> {
  inflight ??= syncOnce().finally(() => {
    inflight = null;
  });
  return inflight;
}

async function syncOnce(): Promise<void> {
  try {
    const known = localDeviceId(localStorage);
    if (!known) return await register(crypto.randomUUID());
    const result = await heartbeat(getClient(), known, Date.now());
    if (result.state === 'revoked') return await leave();
    if (result.state === 'missing') return await register(known);
    savePolicy(localStorage, result.device.policy);
    set({ deviceId: known, policy: result.device.policy, createdAt: result.device.createdAt });
  } catch {
    /* offline or server down: keep the last known policy */
  }
}

export function startDeviceSession(): () => void {
  void biometricAvailable().then((available) => set({ biometricAvailable: available }));
  void sync();
  const timer = setInterval(() => void sync(), HEARTBEAT_MS);
  const onVisible = () => {
    if (document.visibilityState === 'visible') void sync();
  };
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onVisible);
  };
}

/** Changes this device's policy. Choosing biometrics enrols the authenticator first. */
export async function changePolicy(patch: Partial<DevicePolicy>): Promise<boolean> {
  const id = state.deviceId;
  if (!id) return false;
  const wantsBiometric = patch.open === 'biometric' || patch.secrets === 'biometric';
  if (wantsBiometric && !hasBiometricCredential() && !(await enrolBiometric())) return false;
  const before = state.policy;
  const next = { ...before, ...patch };
  set({ policy: next, biometric: hasBiometricCredential() });
  try {
    const saved = await setDevicePolicy(getClient(), id, patch);
    savePolicy(localStorage, saved);
    set({ policy: saved });
    return true;
  } catch {
    set({ policy: before });
    return false;
  }
}
