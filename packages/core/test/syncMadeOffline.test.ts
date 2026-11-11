import { describe, expect, it } from 'vitest';
import { coalesce } from '../src/sync/coalesce';
import type { NewOp } from '../src/sync/coalesce';
import type { QueuedOp } from '../src/sync/types';
import { harnessWithNote } from './syncFake';

describe('which edits were made offline', () => {
  it('stamps an edit typed while the engine is offline and carries it into the conflict', async () => {
    const s = await harnessWithNote('a\nb');
    s.engine.setOffline(true);
    await s.engine.update('notes', 'n1', { body: 'x\nb' });
    expect((await s.store.getQueue())[0]?.madeOffline).toBe(true);

    s.server.external('notes', 'n1', { body: 'y\nb' }, 'dev-1');
    s.engine.setOffline(false);
    await s.engine.syncNow();
    const [conflict] = await s.engine.conflicts();
    expect(conflict?.mineOffline).toBe(true);
  });

  it('leaves an edit typed online unstamped, so the other side was the offline one', async () => {
    const s = await harnessWithNote('a\nb');
    await s.engine.update('notes', 'n1', { body: 'x\nb' });
    expect((await s.store.getQueue())[0]?.madeOffline).toBeUndefined();

    s.server.external('notes', 'n1', { body: 'y\nb' }, 'dev-1');
    await s.engine.syncNow();
    const [conflict] = await s.engine.conflicts();
    expect(conflict?.mineOffline).toBe(false);
  });

  it('keeps the stamp when a later save folds into the same op', () => {
    const op = (offline: boolean, body: string): NewOp => ({
      table: 'notes',
      id: 'n1',
      kind: 'update',
      patch: { body },
      baseUpdatedAt: 'u',
      baseBody: 'a',
      at: 't',
      ...(offline && { madeOffline: true }),
    });
    const queued: QueuedOp = { ...op(true, 'x'), seq: 1 };
    expect(coalesce([queued], op(false, 'xy')).replace?.madeOffline).toBe(true);
    const online: QueuedOp = { ...op(false, 'x'), seq: 1 };
    expect(coalesce([online], op(true, 'xy')).replace?.madeOffline).toBe(true);
  });
});

describe('an edit typed before the outage was noticed', () => {
  it('is stamped once a request fails with a network error, and the conflict says so', async () => {
    const s = await harnessWithNote('a\nb');
    s.server.state.down = true;
    await s.engine.update('notes', 'n1', { body: 'x\nb' });
    expect((await s.store.getQueue())[0]?.madeOffline).toBeUndefined();

    await s.engine.syncNow();
    expect((await s.store.getQueue())[0]?.madeOffline).toBe(true);

    s.server.state.down = false;
    s.server.external('notes', 'n1', { body: 'y\nb' }, 'dev-1');
    await s.engine.syncNow();
    const [conflict] = await s.engine.conflicts();
    expect(conflict?.mineOffline).toBe(true);
  });
});
