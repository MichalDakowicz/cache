import { describe, expect, it, vi } from 'vitest';
import { broadcastAppLock, onAppLockMessage } from './appLockChannel';

describe('the app lock channel', () => {
  it('carries lock (with its idle setting) and unlock to another channel, nothing else', async () => {
    const heard: unknown[] = [];
    const stop = onAppLockMessage((m) => heard.push(m));
    const peer = new BroadcastChannel('cache-app-lock');
    peer.postMessage({ kind: 'lock', idle: 15 });
    peer.postMessage({ kind: 'lock' });
    peer.postMessage({ kind: 'unlock' });
    peer.postMessage({ kind: 'other' });
    peer.postMessage('lock');
    await vi.waitFor(() => expect(heard).toHaveLength(3));
    expect(heard).toEqual([{ kind: 'lock', idle: 15 }, { kind: 'lock' }, { kind: 'unlock' }]);
    stop();
    peer.close();
  });

  it('reaches another channel from here', async () => {
    const peer = new BroadcastChannel('cache-app-lock');
    const got = new Promise((resolve) => (peer.onmessage = (e) => resolve(e.data)));
    broadcastAppLock({ kind: 'lock', idle: 5 });
    expect(await got).toEqual({ kind: 'lock', idle: 5 });
    peer.close();
  });
});
