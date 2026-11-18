import { forgetDevice, type KeyValueStore } from '@cache/core';

/** Set before anything is wiped and cleared when it is all gone: still set means a wipe was cut short. */
export const WIPING_KEY = 'cache-wiping';

/**
 * What survives a removal from Devices in the key-value store: the address (so Connect can show it
 * again), whose phone it was, and the theme. The session, device identity, policy, password time,
 * lock and cached server config all go.
 */
export const KEEP_ON_WIPE = ['cache-server', 'cache-owner-id', 'cache-theme', WIPING_KEY] as const;

/** Set after a removal so Connect says why it is back; cleared by the next sign-in. */
export const REMOVED_KEY = 'cache-removed-notice';

/**
 * A sign-in found this phone's row removed: only the device identity (id, policy, password time,
 * open days) goes. The new session and server config are what that sign-in just made.
 */
export const forgetDeviceIdentity = (store: KeyValueStore): void => forgetDevice(store);

/**
 * Runs a wipe so a kill part-way leaves a trace: the marker is written first, survives the
 * key-value wipe, and goes only after the removal notice (if any) is in place.
 */
export function runWipe(store: KeyValueStore, removed: boolean, wipe: () => void): void {
  store.setItem(WIPING_KEY, '1');
  wipe();
  if (removed) store.setItem(REMOVED_KEY, '1');
  store.removeItem(WIPING_KEY);
}

/**
 * A sign-in after a removal (the notice is set) or after a wipe that was cut short by a kill must
 * not open a copy that may be the removed phone's: it is wiped first, even when the server and
 * owner match. A phone that never finished registering is not one of these: its copy stays.
 */
export const copyMustGo = (input: { removedNotice: boolean; wipeUnfinished: boolean }): boolean =>
  input.removedNotice || input.wipeUnfinished;
