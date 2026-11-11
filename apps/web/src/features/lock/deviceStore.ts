import { clearAllDrafts } from '../docs/draft';
import { resumeSync, wipeLocalCopy } from '../sync/syncInstance';
import { useSyncExternalStore } from 'react';
import {
  DEVICE_ID_KEY,
  deviceNameFromUserAgent,
  forgetDevice,
  getClient,
  heartbeat,
  listenRevoked,
  localDeviceId,
  localPasswordAt,
  localPolicy,
  randomUuid,
  recordContact,
  refreshKeyWrap,
  registerDevice,
  revokeDevice,
  revokesDevice,
  saveDeviceId,
  savePasswordAt,
  savePolicy,
  setDevicePolicy,
  subscribeDevices,
  type DevicePolicy,
} from '@cache/core';
import {
  biometricAvailable,
  enrolBiometric,
  forgetBiometricCredential,
  hasBiometricCredential,
} from './biometric';
import { deviceIdVanished } from './deviceIdVanished';
import { forgetDeviceKey } from './deviceKey';
import { markLeaving } from './lockStore';
import { adoptSavedPolicy } from './policySync';
import { lockSecrets } from './secretsSession';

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

/** The policy as saved on this device, which other tabs change; memory can be behind it. */
export const currentPolicy = (): DevicePolicy => localPolicy(localStorage);
/** What this tab's screens currently show. */
export const livePolicy = (): DevicePolicy => state.policy;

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

/**
 * Leaves this device: forgets its identity, ends only this device's session, back to sign-in. The
 * heartbeat and the live devices feed can both find the sign-out; it happens once.
 */
let leaving: Promise<void> | null = null;
function leave(): Promise<void> {
  leaving ??= leaveNow();
  return leaving;
}

async function leaveNow(): Promise<void> {
  markLeaving();
  // a step that fails must not leave the page here: the guard above holds this promise for good
  try {
    forgetDevice(localStorage);
    forgetBiometricCredential();
    clearAllDrafts();
    await wipeLocalCopy();
    await forgetDeviceKey();
    await getClient().auth.signOut({ scope: 'local' });
  } finally {
    location.reload();
  }
}

export async function disconnectThisDevice(): Promise<void> {
  const id = state.deviceId;
  try {
    if (id) await revokeDevice(getClient(), id);
  } catch {
    /* offline: the session still ends here */
  }
  await leave();
}

/**
 * The password interval is decided on this device. A server without the interval migration may
 * hold another value or refuse a new one; the local choice stays and is pushed when it can be.
 */
function reconcile(id: string, server: DevicePolicy): DevicePolicy {
  const saved = localPolicy(localStorage);
  const interval = saved.passwordIntervalDays;
  const policy = { ...server, passwordIntervalDays: interval };
  // compared with what is saved, so a change another tab already made does not lock this one again
  if (policy.secrets !== saved.secrets) lockSecrets(false);
  if (policy.secrets === 'password' && saved.secrets !== 'password') void forgetDeviceKey();
  savePolicy(localStorage, policy);
  if (server.passwordIntervalDays !== interval) {
    void setDevicePolicy(getClient(), id, { passwordIntervalDays: interval }).catch(() => {});
  }
  return policy;
}

async function register(id: string): Promise<void> {
  const now = Date.now();
  const device = await registerDevice(getClient(), {
    id,
    name: deviceNameFromUserAgent(navigator.userAgent),
  });
  saveDeviceId(localStorage, id);
  recordContact(localStorage);
  if (localPasswordAt(localStorage) === null) savePasswordAt(localStorage, now);
  const policy = reconcile(id, device.policy);
  set({ deviceId: id, policy, createdAt: device.createdAt });
}

/** Registers on first sign-in, then keeps last_seen fresh and checks for a remote sign-out. */
let inflight: Promise<void> | null = null;
export function sync(): Promise<void> {
  inflight ??= syncOnce(false).finally(() => {
    inflight = null;
  });
  return inflight;
}

/**
 * Heartbeat right after a password sign-in or confirmation in this tab, so the server ties this
 * device to the NEW session at once. A device row revoked from elsewhere is replaced by a fresh
 * one here (the owner just proved the password), without reloading. Never throws.
 */
export async function syncAfterAuth(): Promise<void> {
  if (inflight) await inflight;
  inflight = syncOnce(true)
    .then(resumeSync)
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** A browser whose device was signed out remotely starts over with a new identity. */
async function replaceDevice(): Promise<void> {
  forgetDevice(localStorage);
  forgetBiometricCredential();
  await forgetDeviceKey();
  const id = randomUuid();
  // saved before the network call so other tabs see one id change, not a forgotten device
  saveDeviceId(localStorage, id);
  set({ biometric: false });
  await register(id);
}

async function syncOnce(afterAuth: boolean): Promise<void> {
  try {
    const known = localDeviceId(localStorage);
    if (!known) {
      if (deviceIdVanished(state.deviceId, known)) return reloadForgetting();
      return await register(randomUuid());
    }
    const result = await heartbeat(getClient(), known);
    // no session and a refusal: the auth server is down, so nothing is known and nothing is wiped
    if (result.state === 'unreachable') return;
    recordContact(localStorage);
    if (result.state === 'signed-out') {
      // the server no longer accepts this session: the copy and the drafts go at once (drafts hold
      // plaintext notes; the wipe also stops savers writing new ones), then the gate takes over
      clearAllDrafts();
      await wipeLocalCopy();
      await forgetDeviceKey();
      await getClient().auth.signOut({ scope: 'local' });
      return;
    }
    if (result.state === 'revoked') return afterAuth ? await replaceDevice() : await leave();
    if (result.state === 'missing') return await register(known);
    const policy = reconcile(known, result.device.policy);
    set({ deviceId: known, policy, createdAt: result.device.createdAt });
    // the wrapped key kept for offline password checks follows a password change made elsewhere
    void refreshKeyWrap();
  } catch {
    /* offline or server down: keep the last known policy */
  }
}

/** The device id is gone, so the key kept for it goes too before the page starts over. */
function reloadForgetting(): void {
  void forgetDeviceKey().finally(() => location.reload());
}

/** A heartbeat that began before the sign-out may have missed it; ask again after it. */
async function inflightThenSync(): Promise<void> {
  if (inflight) await inflight.catch(() => undefined);
  await sync();
}

export function startDeviceSession(): () => void {
  if (currentPolicy().secrets === 'password') void forgetDeviceKey();
  void biometricAvailable().then((available) => set({ biometricAvailable: available }));
  void sync();
  const timer = setInterval(() => void sync(), HEARTBEAT_MS);
  let stopLive: (() => void) | undefined;
  try {
    // a sign-out from another device ends this one at once; the heartbeat stays as the fallback
    const stopRows = subscribeDevices((change) => {
      if (revokesDevice(change, state.deviceId)) void leave();
    });
    // this device's own row is hidden from the feed once revoked; the announcement reaches it
    const stopHeard = listenRevoked(getClient(), (id) => {
      if (id === state.deviceId) void inflightThenSync();
    });
    stopLive = () => {
      stopRows();
      stopHeard();
    };
  } catch {
    /* no live feed: the heartbeat finds it within a minute */
  }
  const onVisible = () => {
    if (document.visibilityState !== 'visible') return;
    void sync();
  };
  const onOnline = () => void Promise.all([sync(), refreshKeyWrap()]);
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('online', onOnline);
  const onStorage = (e: StorageEvent) => {
    const adopted = adoptSavedPolicy(state.policy, currentPolicy(), () => lockSecrets(false));
    if (adopted) set({ policy: adopted });
    if (e.key !== DEVICE_ID_KEY && e.key !== null) return;
    if (deviceIdVanished(state.deviceId, localDeviceId(localStorage))) reloadForgetting();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    clearInterval(timer);
    stopLive?.();
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('online', onOnline);
    window.removeEventListener('storage', onStorage);
  };
}

/** Changes this device's policy. Choosing biometrics enrols the authenticator first. */
export async function changePolicy(patch: Partial<DevicePolicy>): Promise<boolean> {
  const id = state.deviceId;
  if (!id) return false;
  const wantsBiometric = patch.open === 'biometric' || patch.secrets === 'biometric';
  if (wantsBiometric && !hasBiometricCredential() && !(await enrolBiometric())) return false;
  const before = currentPolicy();
  const next = { ...before, ...patch };
  // a session opened under the old policy must not outlive it
  if (next.secrets !== before.secrets) lockSecrets();
  set({ policy: next, biometric: hasBiometricCredential() });
  savePolicy(localStorage, next);
  if (patch.secrets === 'password') await forgetDeviceKey();
  try {
    const saved = await setDevicePolicy(getClient(), id, patch);
    const kept = { ...saved, passwordIntervalDays: next.passwordIntervalDays };
    savePolicy(localStorage, kept);
    set({ policy: kept });
    return true;
  } catch {
    // an unmigrated server refuses new interval values: the device keeps its own choice
    const kept = { ...before, passwordIntervalDays: next.passwordIntervalDays };
    savePolicy(localStorage, kept);
    set({ policy: kept });
    return patch.open === undefined && patch.secrets === undefined;
  }
}
