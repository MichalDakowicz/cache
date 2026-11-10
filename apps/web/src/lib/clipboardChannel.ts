const NAME = 'cache-clipboard';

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

/** Tells the other Cache tabs that the clipboard was overwritten here. Carries no data. */
export function broadcastCopied(): void {
  try {
    open()?.postMessage('copied');
  } catch {
    /* no other tabs to tell */
  }
}

export function onRemoteCopy(callback: () => void): void {
  const c = open();
  if (c) c.onmessage = (e: MessageEvent) => e.data === 'copied' && callback();
}
