const NAME = 'cache-app-lock';

/** `idle` is the setting (minutes) an idle lock came from; it carries no secret. */
export type AppLockMessage = { kind: 'lock'; idle?: number } | { kind: 'unlock' };

let channel: BroadcastChannel | null | undefined;

function open(): BroadcastChannel | null {
  if (channel === undefined) {
    try {
      channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(NAME);
    } catch {
      channel = null;
    }
  }
  return channel;
}

/** Tells the other tabs of this browser that the app locked or unlocked here. */
export function broadcastAppLock(message: AppLockMessage): void {
  try {
    open()?.postMessage(message);
  } catch {
    /* no other tabs to tell */
  }
}

export function onAppLockMessage(callback: (message: AppLockMessage) => void): () => void {
  const c = open();
  if (!c) return () => {};
  const handler = (e: MessageEvent) => {
    const data = e.data as { kind?: string; idle?: unknown } | null;
    if (data?.kind === 'lock') {
      callback(
        typeof data.idle === 'number' ? { kind: 'lock', idle: data.idle } : { kind: 'lock' },
      );
    } else if (data?.kind === 'unlock') callback({ kind: 'unlock' });
  };
  c.addEventListener('message', handler);
  return () => c.removeEventListener('message', handler);
}
