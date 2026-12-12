import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Workspace } from '@cache/core';
import { wipeLocalCopy } from '../sync/syncInstance';
import {
  rememberScope,
  rememberWorkspace,
  resetWorkspaceMemory,
  storedScope,
  storedWorkspace,
  subscribeWorkspaceMemory,
} from './workspaceMemory';
import { publishWorkspaces, workspaceSnapshot } from './workspaceSnapshot';

const store = new Map<string, string>();
let refuseWrites = false;

beforeEach(() => {
  store.clear();
  refuseWrites = false;
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (refuseWrites) throw new Error('full');
      store.set(k, v);
    },
    removeItem: (k: string) => void store.delete(k),
  });
  resetWorkspaceMemory();
  publishWorkspaces({ all: [], live: [] });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('web workspace state on local copy wipe', () => {
  it('clears both storage keys, in-memory state, listeners and the published snapshot', async () => {
    const main = { id: 'main', isMain: true } as Workspace;
    publishWorkspaces({ all: [main], live: [main] });
    rememberWorkspace('matro');
    rememberScope('all');
    const listener = vi.fn();
    const stop = subscribeWorkspaceMemory(listener);

    await wipeLocalCopy();
    stop();

    expect(store.has('cache-workspace')).toBe(false);
    expect(store.has('cache-search-scope')).toBe(false);
    expect(storedWorkspace()).toBeNull();
    expect(storedScope()).toBe('this');
    expect(listener).toHaveBeenCalledOnce();
    expect(workspaceSnapshot()).toEqual({ all: [], live: [] });
  });

  it('clears the in-memory copy even when localStorage refused writes', async () => {
    refuseWrites = true;
    rememberWorkspace('lab');
    rememberScope('all');
    expect(storedWorkspace()).toBe('lab');
    expect(storedScope()).toBe('all');

    await wipeLocalCopy();

    expect(storedWorkspace()).toBeNull();
    expect(storedScope()).toBe('this');
  });
});
