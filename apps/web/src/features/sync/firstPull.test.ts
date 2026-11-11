import { createMemoryStore } from '@cache/core';
import type { SyncRemote } from '@cache/core';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  firstPullFailed,
  firstPullSettled,
  resetFirstPull,
  settleFirstPull,
  trackFirstPull,
} from './firstPull';

const remote = (fail: boolean): SyncRemote => ({
  pull: async () => {
    if (fail) throw new Error('down');
    return [];
  },
  fetch: async () => null,
  insert: async () => {
    throw new Error('unused');
  },
  update: async () => null,
  remove: async () => undefined,
  syncTags: async () => undefined,
});

beforeEach(resetFirstPull);

describe('trackFirstPull', () => {
  it('is over once both tables are written, and not before', async () => {
    const tracked = trackFirstPull(createMemoryStore(), remote(false));
    expect(firstPullSettled()).toBe(false);
    await tracked.store.replaceRows('notes', await tracked.remote.pull('notes'));
    expect(firstPullSettled()).toBe(false);
    await tracked.store.replaceRows('docs', await tracked.remote.pull('docs'));
    expect(firstPullSettled()).toBe(true);
    expect(firstPullFailed()).toBe(false);
  });

  it('a failed read settles as failed, and a later good pull clears it', async () => {
    const bad = trackFirstPull(createMemoryStore(), remote(true));
    await expect(bad.remote.pull('notes')).rejects.toThrow('down');
    expect(firstPullFailed()).toBe(true);
    const good = trackFirstPull(createMemoryStore(), remote(false));
    await good.store.replaceRows('notes', []);
    await good.store.replaceRows('docs', []);
    expect(firstPullFailed()).toBe(false);
  });
});

describe('settleFirstPull', () => {
  it('the slow-pull cap does not undo a pull that worked', () => {
    settleFirstPull(true);
    settleFirstPull(false);
    expect(firstPullFailed()).toBe(false);
  });

  it('the cap marks a pull that never answered as failed, until one works', () => {
    settleFirstPull(false);
    expect(firstPullSettled()).toBe(true);
    expect(firstPullFailed()).toBe(true);
    settleFirstPull(true);
    expect(firstPullFailed()).toBe(false);
  });

  it('a reset makes the next pull a first pull again', () => {
    settleFirstPull(true);
    resetFirstPull();
    expect(firstPullSettled()).toBe(false);
  });
});
