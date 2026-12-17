import { createMemoryStore } from '../src';
import type { SyncRemote } from '../src';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  capFirstPull,
  fetchFailureCount,
  firstPullFailed,
  firstPullSettled,
  resetFirstPull,
  settleFirstPull,
  trackFirstPull,
} from '../src/syncView/firstPull';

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
  it('is over once every table is written, and not before', async () => {
    const tracked = trackFirstPull(createMemoryStore(), remote(false));
    expect(firstPullSettled()).toBe(false);
    await tracked.store.replaceRows('workspaces', await tracked.remote.pull('workspaces'));
    await tracked.store.replaceRows('folders', await tracked.remote.pull('folders'));
    await tracked.store.replaceRows('notes', await tracked.remote.pull('notes'));
    expect(firstPullSettled()).toBe(false);
    await tracked.store.replaceRows('docs', await tracked.remote.pull('docs'));
    expect(firstPullSettled()).toBe(false);
    await tracked.store.replaceRows('images', await tracked.remote.pull('images'));
    expect(firstPullSettled()).toBe(true);
    expect(firstPullFailed()).toBe(false);
  });

  it('a failed read settles as failed, and a later good pull clears it', async () => {
    const bad = trackFirstPull(createMemoryStore(), remote(true));
    await expect(bad.remote.pull('notes')).rejects.toThrow('down');
    expect(firstPullFailed()).toBe(true);
    const good = trackFirstPull(createMemoryStore(), remote(false));
    await good.store.replaceRows('workspaces', []);
    await good.store.replaceRows('folders', []);
    await good.store.replaceRows('notes', []);
    await good.store.replaceRows('docs', []);
    await good.store.replaceRows('images', []);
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

describe('capFirstPull', () => {
  it('stops lists waiting without calling a slow pull a failure', () => {
    capFirstPull();
    expect(firstPullSettled()).toBe(true);
    expect(firstPullFailed()).toBe(false);
  });

  it('a slow pull that then really fails is a failure', () => {
    capFirstPull();
    settleFirstPull(false);
    expect(firstPullFailed()).toBe(true);
  });

  it('a slow pull that then works stays fine', () => {
    capFirstPull();
    settleFirstPull(true);
    expect(firstPullFailed()).toBe(false);
  });
});

describe('fetchFailureCount', () => {
  it('counts single-row reads that did not get through', async () => {
    const down: SyncRemote = {
      ...remote(false),
      fetch: async () => {
        throw new Error('down');
      },
    };
    const { remote: tracked } = trackFirstPull(createMemoryStore(), down);
    const before = fetchFailureCount();
    await expect(tracked.fetch('notes', 'a')).rejects.toThrow('down');
    expect(fetchFailureCount()).toBe(before + 1);
    const ok = trackFirstPull(createMemoryStore(), remote(false)).remote;
    await ok.fetch('notes', 'a');
    expect(fetchFailureCount()).toBe(before + 1);
  });
});
