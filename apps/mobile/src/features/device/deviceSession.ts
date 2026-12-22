import {
  getClient,
  heartbeat,
  listenRevokedUntilGone,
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
import { biometricAvailable } from '../../native/biometric';
import { phoneName } from '../../native/deviceName';
import { isForeground, onAppState } from '../../native/appState';
import { keepLive } from '../../native/keepLive';
import { isOnline, onConnectivity } from '../../native/network';
import { keyValue } from '../../native/storage';
import { sessionStore } from '../connect/sessionStore';
import { forgetSecrets } from '../secrets/forget';
import { deviceStore } from './deviceState';
import { reconcile } from './policy';
import { forgetDeviceIdentity } from '../../lib/wipe';
import { checkRevokedAndWipe, wipeThisPhone } from './revoked';

const HEARTBEAT_MS = 60_000;

/** The server answered: the "synced" line and the phone's own contact record move. */
function contacted(): void {
  recordContact(keyValue);
  deviceStore.set({ contactAt: Date.now() });
}

/** A removal this phone started itself says nothing on Connect; one from elsewhere does. */
let quiet = false;
let leaving: Promise<void> | null = null;

/**
 * Leaves this phone: forgets what it held, ends only its own session, back to Connect. The
 * heartbeat and the live devices feed can both find the removal; it happens once.
 */
function leave(): Promise<void> {
  leaving ??= leaveNow().finally(() => {
    leaving = null;
    quiet = false;
  });
  return leaving;
}

async function leaveNow(): Promise<void> {
  sessionStore.set({ leaving: true });
  try {
    // online, the session is ended on the server first (it needs the token the wipe removes)
    if (isOnline())
      await getClient()
        .auth.signOut({ scope: 'local' })
        .catch(() => undefined);
    wipeThisPhone(!quiet);
    await getClient().auth.signOut({ scope: 'local' });
  } finally {
    sessionStore.set({ status: 'idle', leaving: false });
  }
}

export async function disconnectThisDevice(): Promise<void> {
  const id = deviceStore.get().deviceId;
  quiet = true;
  try {
    if (id) await revokeDevice(getClient(), id);
  } catch {
    /* offline: the session still ends here */
  }
  await leave();
}

async function register(id: string): Promise<void> {
  const now = Date.now();
  const device = await registerDevice(getClient(), { id, name: phoneName() });
  saveDeviceId(keyValue, id);
  contacted();
  if (localPasswordAt(keyValue) === null) savePasswordAt(keyValue, now);
  deviceStore.set({
    deviceId: id,
    policy: reconcile(id, device.policy),
    createdAt: device.createdAt,
  });
  void refreshKeyWrap();
}

let inflight: Promise<void> | null = null;

/** Registers on first sign-in, then keeps last_seen fresh and checks for a remote sign-out. */
export function sync(): Promise<void> {
  inflight ??= syncOnce(false).finally(() => {
    inflight = null;
  });
  return inflight;
}

/**
 * Heartbeat right after a password sign-in or confirmation, so the server ties this phone to the
 * NEW session at once. A row revoked from elsewhere is replaced by a fresh one here (the owner just
 * proved the password). Never throws.
 */
export async function syncAfterAuth(): Promise<void> {
  if (inflight) await inflight;
  inflight = syncOnce(true).finally(() => {
    inflight = null;
  });
  return inflight;
}

/** Signing in showed this phone's row was removed while it was away: it starts over with a new identity. */
async function replaceRevoked(): Promise<void> {
  // the fresh session and server config stay: only the device identity belongs to the old row
  forgetSecrets();
  forgetDeviceIdentity(keyValue);
  deviceStore.set({ deviceId: null, createdAt: null, contactAt: null });
  const id = randomUuid();
  saveDeviceId(keyValue, id);
  await register(id);
}

async function syncOnce(afterAuth: boolean): Promise<void> {
  try {
    const known = localDeviceId(keyValue);
    if (!known) return await register(randomUuid());
    const result = await heartbeat(getClient(), known);
    // no session and a refusal: the auth server may be down, or the session was deleted by a
    // removal; only the server saying this phone was removed wipes anything
    if (result.state === 'unreachable') {
      void checkRevokedAndWipe();
      return;
    }
    contacted();
    if (result.state === 'signed-out') {
      // the session ended without this phone being removed (e.g. a password change elsewhere)
      forgetSecrets();
      await getClient().auth.signOut({ scope: 'local' });
      return;
    }
    if (result.state === 'revoked') return afterAuth ? await replaceRevoked() : await leave();
    if (result.state === 'missing') return await register(known);
    deviceStore.set({
      deviceId: known,
      policy: reconcile(known, result.device.policy),
      createdAt: result.device.createdAt,
    });
    // the wrapped key kept for offline password checks follows a password change made elsewhere
    void refreshKeyWrap();
  } catch {
    /* offline or server down: keep the last known policy */
  }
}

/** A heartbeat that began before the sign-out may have missed it; ask again after it. */
async function inflightThenSync(): Promise<void> {
  if (inflight) await inflight.catch(() => undefined);
  await sync();
}

export function startDeviceSession(): () => void {
  void biometricAvailable().then((available) => deviceStore.set({ biometricAvailable: available }));
  void sync();
  let timer: ReturnType<typeof setInterval> | undefined;
  const startTimer = () => {
    timer ??= setInterval(() => void sync(), HEARTBEAT_MS);
  };
  const stopTimer = () => {
    clearInterval(timer);
    timer = undefined;
  };
  if (isForeground()) startTimer();
  // a sign-out from another device ends this one at once; the heartbeat stays as the fallback
  const stopRows = keepLive(() =>
    subscribeDevices((change) => {
      if (revokesDevice(change, deviceStore.get().deviceId)) void leave();
    }),
  );
  // this phone's own row is hidden from the feed once revoked; the announcement reaches it
  const stopHeard = keepLive(() =>
    listenRevokedUntilGone(getClient(), (id) => {
      if (id === deviceStore.get().deviceId) void inflightThenSync();
    }),
  );
  const stopState = onAppState((active) => {
    if (active) {
      startTimer();
      void biometricAvailable().then((a) => deviceStore.set({ biometricAvailable: a }));
      void sync();
    } else stopTimer();
  });
  const stopNet = onConnectivity((online) => {
    if (online) void sync();
  });
  return () => {
    stopTimer();
    stopRows();
    stopHeard();
    stopState();
    stopNet();
  };
}
