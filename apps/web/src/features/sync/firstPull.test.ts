import { createMemoryStore } from '@cache/core';
import type { SyncRemote } from '@cache/core';
import { describe, expect, it } from 'vitest';
import { firstPullFailed, firstPullSettled, trackFirstPull } from './firstPull';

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
});
