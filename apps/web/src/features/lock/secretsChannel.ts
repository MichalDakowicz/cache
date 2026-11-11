const NAME = 'cache-secrets';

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

/** Tells the other tabs of this browser to lock secrets. Carries no data. */
export function broadcastLock(): void {
  try {
    open()?.postMessage('lock');
  } catch {
    /* no other tabs to tell */
  }
}

export function onRemoteLock(callback: () => void): void {
  const c = open();
  if (c) c.onmessage = (e: MessageEvent) => e.data === 'lock' && callback();
}
