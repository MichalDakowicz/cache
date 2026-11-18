import { askDeviceRevoked, localDeviceId, wipeIfRevoked } from '@cache/core';
import { wipeCacheDir } from '../../native/cacheDir';
import { keyValue, wipeKeyValue } from '../../native/storage';
import { serverFetch } from '../../lib/timedFetch';
import { KEEP_ON_WIPE, runWipe } from '../../lib/wipe';
import { sessionStore } from '../connect/sessionStore';
import { forgetSync } from '../sync/syncInstance';
import { deviceStore } from './deviceState';

/**
 * What this phone held goes: the key-value store (session, device identity, policy, lock) is emptied
 * and its Keystore key replaced. The address and the theme stay so Connect can show the address
 * again. The copy of notes goes with them.
 */
export function wipeThisPhone(removed: boolean): void {
  runWipe(keyValue, removed, () => {
    // first: it makes the copy key useless at once, so a kill or a throw in the wipes below
    // can never leave a readable copy behind the lost marker. Nothing in it reads the key-value store.
    // a throw still propagates (runWipe keeps its marker), but the other wipes always run
    try {
      forgetSync();
    } finally {
      wipeKeyValue(KEEP_ON_WIPE);
      wipeCacheDir();
    }
  });
  deviceStore.set({ deviceId: null, createdAt: null, contactAt: null });
  // every way a phone gets wiped ends on Connect: the app behind it goes with the copy
  sessionStore.set({ status: 'idle' });
}

let checking: Promise<boolean> | null = null;

/** A check still on its way, so a sign-in can wait for it before it registers anything. */
export const revokedCheckInFlight = (): Promise<boolean> => checking ?? Promise.resolve(false);

/**
 * The session is gone: was this phone removed in Settings → Devices? Only a clear yes wipes; no
 * answer or a no keeps everything for the next sign-in. Every place that finds the session gone
 * asks once, together.
 */
export function checkRevokedAndWipe(): Promise<boolean> {
  checking ??= wipeIfRevoked({
    server: keyValue.getItem('cache-server'),
    deviceId: localDeviceId(keyValue),
    ask: (server, id) => askDeviceRevoked(server, id, { storage: keyValue, fetch: serverFetch }),
    wipe: async () => wipeThisPhone(true),
  })
    .catch(() => false)
    .finally(() => {
      checking = null;
    });
  return checking;
}
