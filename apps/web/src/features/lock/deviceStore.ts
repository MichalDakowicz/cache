import { resumeSync } from '../sync/syncInstance';
import {
  DEVICE_ID_KEY,
  deviceNameFromUserAgent,
  forgetDevice,
  getClient,
  heartbeat,
  listenRevoked,
  localDeviceId,
  localPasswordAt,
  randomUuid,
  recordContact,
  refreshKeyWrap,
  registerDevice,
  revokeDevice,
  revokesDevice,
  saveDeviceId,
  savePasswordAt,
  subscribeDevices,
} from '@cache/core';
import { biometricAvailable, forgetBiometricCredential } from './biometric';
import { reconcile } from './devicePolicy';
import { currentPolicy, deviceState, setDeviceState } from './deviceState';
import { deviceIdVanished } from './deviceIdVanished';
import { forgetDeviceKey } from './deviceKey';
import { markLeaving } from './lockStore';
import { adoptSavedPolicy } from './policySync';
import { checkRevokedAndWipe } from './revokedCheck';
import { wipeRevokedDevice } from './revokedCopy';
import { lockSecrets } from './secretsSession';

export { currentPolicy, livePolicy, useDeviceState } from './deviceState';
export { changePolicy } from './devicePolicy';

const HEARTBEAT_MS = 60_000;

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
    await wipeRevokedDevice();
    await getClient().auth.signOut({ scope: 'local' });
  } finally {
    location.reload();
  }
}

export async function disconnectThisDevice(): Promise<void> {
  const id = deviceState().deviceId;
  try {
    if (id) await revokeDevice(getClient(), id);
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
  });
  saveDeviceId(localStorage, id);
  recordContact(localStorage);
  if (localPasswordAt(localStorage) === null) savePasswordAt(localStorage, now);
  const policy = reconcile(id, device.policy);
  setDeviceState({ deviceId: id, policy, createdAt: device.createdAt });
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
  setDeviceState({ biometric: false });
  await register(id);
}

/**
 * Signing in showed this device's row was removed while it was away (or closed): what it held is
 * dropped, then it starts over with a new identity.
 */
async function replaceRevoked(): Promise<void> {
  await wipeRevokedDevice();
  await replaceDevice();
}

async function syncOnce(afterAuth: boolean): Promise<void> {
  try {
    const known = localDeviceId(localStorage);
    if (!known) {
      if (deviceIdVanished(deviceState().deviceId, known)) return reloadForgetting();
      return await register(randomUuid());
    }
    const result = await heartbeat(getClient(), known);
    // no session and a refusal: the auth server may be down, or the session was deleted by a
    // removal; only the server saying this device was removed wipes anything
    if (result.state === 'unreachable') {
      void checkRevokedAndWipe();
      return;
    }
    recordContact(localStorage);
    if (result.state === 'signed-out') {
      // the session ended without this device being removed (e.g. a password change elsewhere):
      // the copy, the queue and the drafts stay for the next sign-in; only the key kept for
      // secrets goes, so they ask for the password again
      await forgetDeviceKey();
      await getClient().auth.signOut({ scope: 'local' });
      return;
    }
    if (result.state === 'revoked') return afterAuth ? await replaceRevoked() : await leave();
    if (result.state === 'missing') return await register(known);
    const policy = reconcile(known, result.device.policy);
    setDeviceState({ deviceId: known, policy, createdAt: result.device.createdAt });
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
  void biometricAvailable().then((available) => setDeviceState({ biometricAvailable: available }));
  void sync();
  const timer = setInterval(() => void sync(), HEARTBEAT_MS);
  let stopLive: (() => void) | undefined;
  try {
    // a sign-out from another device ends this one at once; the heartbeat stays as the fallback
    const stopRows = subscribeDevices((change) => {
      if (revokesDevice(change, deviceState().deviceId)) void leave();
    });
    // this device's own row is hidden from the feed once revoked; the announcement reaches it
    const stopHeard = listenRevoked(getClient(), (id) => {
      if (id === deviceState().deviceId) void inflightThenSync();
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
    const adopted = adoptSavedPolicy(deviceState().policy, currentPolicy(), () =>
      lockSecrets(false),
    );
    if (adopted) setDeviceState({ policy: adopted });
    if (e.key !== DEVICE_ID_KEY && e.key !== null) return;
    if (deviceIdVanished(deviceState().deviceId, localDeviceId(localStorage))) reloadForgetting();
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
