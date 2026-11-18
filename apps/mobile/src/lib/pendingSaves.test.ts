import { describe, expect, it } from 'vitest';
import { onFlush, flushAll } from '../features/sync/flushRegistry';
import { createPendingSaves } from './pendingSaves';

describe('pending saves', () => {
  it('settles only once every added save is done, failed ones included', async () => {
    const saves = createPendingSaves();
    let finish: () => void = () => undefined;
    saves.add(new Promise<void>((resolve) => (finish = resolve)));
    saves.add(Promise.reject(new Error('refused')).catch((e: unknown) => Promise.reject(e)));
    let done = false;
    const waiting = saves.settled().then(() => (done = true));
    await Promise.resolve();
    expect(done).toBe(false);
    finish();
    await waiting;
    expect(done).toBe(true);
  });

  it('is what the app waits for on the way out: flushAll awaits a registered flush', async () => {
    const saves = createPendingSaves();
    let finish: () => void = () => undefined;
    saves.add(new Promise<void>((resolve) => (finish = resolve)));
    const off = onFlush(() => saves.settled());
    let flushed = false;
    const all = flushAll().then(() => (flushed = true));
    await new Promise((r) => setTimeout(r, 0));
    expect(flushed).toBe(false);
    finish();
    await all;
    expect(flushed).toBe(true);
    off();
  });
});
