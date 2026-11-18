import { describe, expect, it } from 'vitest';
import {
  createHarness,
  harnessWithNote,
  networkError,
  permanentError,
  transientError,
} from './syncFake';

describe('lastSyncedAt', () => {
  it('moves after an edit that only pushed, not only after a full cycle', async () => {
    const s = createHarness({ start: true });
    await s.engine.syncNow();
    const first = s.engine.status().lastSyncedAt;
    expect(first).not.toBeNull();

    await s.engine.create('notes', { body: 'typed' }, 'n1');
    await expect.poll(() => s.server.get('notes', 'n1')?.body).toBe('typed');
    await expect.poll(() => s.engine.status().lastSyncedAt).not.toBe(first);
    expect(s.engine.status().lastSyncedAt! > first!).toBe(true);
    s.engine.stop();
  });

  it('does not move while an edit is still waiting', async () => {
    const s = createHarness();
    await s.engine.syncNow();
    const first = s.engine.status().lastSyncedAt;
    s.server.state.down = true;
    await s.engine.create('notes', { body: 'x' }, 'n1');
    await s.engine.syncNow();
    expect(s.engine.status().lastSyncedAt).toBe(first);
  });

  it('moves after a realtime change is applied', async () => {
    const s = await harnessWithNote('old');
    await s.engine.syncNow();
    const before = s.engine.status().lastSyncedAt;
    s.server.external('notes', 'n1', { body: 'newer' });
    await s.engine.applyChange('notes', { type: 'update', id: 'n1' });
    expect(s.engine.status().lastSyncedAt! > before!).toBe(true);
  });

  it('does not move when the realtime read fails', async () => {
    const s = await harnessWithNote('old');
    await s.engine.syncNow();
    const before = s.engine.status().lastSyncedAt;
    s.server.failNext(networkError());
    await s.engine.applyChange('notes', { type: 'update', id: 'n1' });
    expect(s.engine.status().lastSyncedAt).toBe(before);
  });
});

describe('refused', () => {
  it('counts only edits the server refused for good', async () => {
    const s = createHarness();
    s.server.failNext(permanentError());
    await s.engine.create('notes', { body: 'refused' }, 'bad');
    await s.engine.syncNow();
    expect(s.engine.status()).toMatchObject({ refused: 1, failing: true, pending: 0 });
  });

  it('stays 0 for edits that keep failing but are still retried', async () => {
    const s = createHarness();
    for (let i = 0; i < 3; i++) s.server.failNext(transientError());
    await s.engine.create('notes', { body: 'slow' }, 'n1');
    for (let i = 0; i < 3; i++) await s.engine.syncNow();
    expect(s.engine.status()).toMatchObject({ refused: 0, failing: true, pending: 1 });
  });
});

describe('pulledOnce', () => {
  it('stays false when a realtime change lands before any full pull, true once a pull completes', async () => {
    const s = createHarness();
    s.server.seed('notes', { id: 'n1', body: 'x', title: 'x' });
    await s.engine.applyChange('notes', { type: 'insert', id: 'n1' });
    expect(s.engine.status().lastSyncedAt).not.toBeNull();
    expect(s.engine.status().pulledOnce).toBe(false);
    await s.engine.pull();
    expect(s.engine.status().pulledOnce).toBe(true);
  });

  it('stays false when the first pull fails', async () => {
    const s = createHarness();
    s.server.failNext(networkError());
    await s.engine.pull();
    expect(s.engine.status().pulledOnce).toBe(false);
  });

  it('is not carried to a fresh store', async () => {
    const s = await harnessWithNote('old');
    expect(s.engine.status().pulledOnce).toBe(true);
    expect(createHarness().engine.status().pulledOnce).toBe(false);
  });
});
