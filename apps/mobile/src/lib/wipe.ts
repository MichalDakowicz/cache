import { forgetDevice, type KeyValueStore } from '@cache/core';

/**
 * What survives a removal from Devices in the key-value store: the address (so Connect can show it
 * again), whose phone it was, and the theme. The session, device identity, policy, password time,
 * lock and cached server config all go.
 */
export const KEEP_ON_WIPE = ['cache-server', 'cache-owner-id', 'cache-theme'] as const;

/** Set after a removal so Connect says why it is back; cleared by the next sign-in. */
export const REMOVED_KEY = 'cache-removed-notice';

/**
 * A sign-in found this phone's row removed: only the device identity (id, policy, password time,
 * open days) goes. The new session and server config are what that sign-in just made.
 */
export const forgetDeviceIdentity = (store: KeyValueStore): void => forgetDevice(store);

/**
 * A sign-in after a removal (the notice is set) or with no device identity left (a removal that was
 * cut short by a kill) must not open a copy that may be the removed phone's: it is wiped first,
 * even when the server and owner match.
 */
export const copyMustGo = (input: { removedNotice: boolean; deviceId: string | null }): boolean =>
  input.removedNotice || input.deviceId === null;
