import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Workspace } from '@cache/core';
import { newItemPlace } from './newItemPlace';
import { publishWorkspaces } from './workspaceSnapshot';
import { rememberWorkspace } from './workspaceMemory';

const ws = (id: string, isMain = false, deletedAt: string | null = null): Workspace => ({
  id,
  name: id,
  isMain,
  position: 0,
  deletedAt,
  deletedContents: null,
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
});

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  publishWorkspaces({ all: [], live: [] });
});

describe('newItemPlace', () => {
  // first: the device remembers what it was told for the rest of the run
  it('adds nothing when nothing is known: the server then uses Main', () => {
    expect(newItemPlace()).toEqual({});
  });
  it('is the workspace being shown, read in the same tick', () => {
    const list = [ws('main', true), ws('matro')];
    publishWorkspaces({ all: list, live: list });
    rememberWorkspace('matro');
    const place = newItemPlace();
    rememberWorkspace('main');
    expect(place).toEqual({ workspace_id: 'matro' });
  });
  it('is Main when the remembered workspace was deleted', () => {
    const list = [ws('main', true), ws('matro', false, '2026-02-01')];
    publishWorkspaces({ all: list, live: [list[0]!] });
    rememberWorkspace('matro');
    expect(newItemPlace()).toEqual({ workspace_id: 'main' });
  });
  it('is the remembered one before the workspaces are on this device, never silently Main', () => {
    rememberWorkspace('matro');
    expect(newItemPlace()).toEqual({ workspace_id: 'matro' });
  });
});
