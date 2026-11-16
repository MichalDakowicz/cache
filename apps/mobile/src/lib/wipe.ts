/**
 * What survives a removal from Devices in the key-value store: the address (so Connect can show it
 * again), whose phone it was, and the theme. The session, device identity, policy, password time,
 * lock and cached server config all go.
 */
export const KEEP_ON_WIPE = ['cache-server', 'cache-owner-id', 'cache-theme'] as const;

/** Set after a removal so Connect says why it is back; cleared by the next sign-in. */
export const REMOVED_KEY = 'cache-removed-notice';
