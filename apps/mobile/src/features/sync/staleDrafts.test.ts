import type { SyncEngine } from '@cache/core';
import { describe, expect, it, vi } from 'vitest';

const cleared: string[] = [];
vi.mock('./drafts', () => ({
  noteDraftIds: () => ['n1'],
  readNoteDraft: () => ({ body: 'typed', base: { updatedAt: 't', body: 'old' } }),
  clearNoteDraft: (id: string) => void cleared.push(id),
  docDraftIds: () => ['d1'],
  readDocDraft: () => ({ body: '# typed', base: { updatedAt: 't', body: '# old' } }),
  clearDocDraft: (id: string) => void cleared.push(id),
}));
vi.mock('./openStore', () => ({ isStoreDurable: () => true }));

import { dropStaleDrafts } from './staleDrafts';

function engineWith(status: { lastSyncedAt: string | null; pulledOnce: boolean }) {
  const listeners = new Set<() => void>();
  const state = { ...status };
  const engine = {
    row: async () => null,
    status: () => state,
    subscribe: (fn: () => void) => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
  } as unknown as SyncEngine;
  return {
    engine,
    set: (s: Partial<typeof state>) => (Object.assign(state, s), listeners.forEach((f) => f())),
  };
}

const settle = () => new Promise((r) => setTimeout(r, 0));

describe('dropStaleDrafts', () => {
  it('keeps the draft of a missing row until a full pull of this copy has completed', async () => {
    cleared.length = 0;
    const e = engineWith({ lastSyncedAt: null, pulledOnce: false });
    dropStaleDrafts(e.engine);
    await settle();
    e.set({ lastSyncedAt: 'now' }); // a realtime change marked it synced; nothing was pulled
    await settle();
    expect(cleared).toEqual([]);
    e.set({ pulledOnce: true });
    await settle();
    expect(cleared).toEqual(['n1', 'd1']);
  });
  it('keeps a doc draft when its stored body differs', async () => {
    cleared.length = 0;
    const e = engineWith({ lastSyncedAt: 'now', pulledOnce: true });
    e.engine.row = async () => ({ body: '# other' }) as never;
    dropStaleDrafts(e.engine);
    await settle();
    expect(cleared).not.toContain('d1');
  });
});
