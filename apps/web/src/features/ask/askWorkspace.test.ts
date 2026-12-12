import type { Workspace } from '@cache/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { publishWorkspaces } from '../workspaces/workspaceSnapshot';
import { init } from './askRunsFixtures';
import { requestOf } from './askDrive';

const ws = (id: string, isMain = false): Workspace => ({
  id,
  name: id,
  isMain,
  position: 0,
  deletedAt: null,
  deletedContents: null,
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
});
const main = ws('main', true);
const matro = ws('matro');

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

const publish = (list: Workspace[]) => publishWorkspaces({ all: list, live: list });
const body = () => requestOf(init(), { tools: [], skipped: [] });

describe('the workspace an Ask, Find or Research request carries', () => {
  it('is the workspace in view while there is more than one', () => {
    publish([main, matro]);
    store.set('cache-workspace', 'matro');
    expect(body().workspace).toBe('matro');
  });
  it('is Main when nothing was remembered', () => {
    publish([main, matro]);
    expect(body().workspace).toBe('main');
  });
  it('is left out when the scope is All', () => {
    publish([main, matro]);
    store.set('cache-workspace', 'matro');
    store.set('cache-search-scope', 'all');
    expect(body()).not.toHaveProperty('workspace');
  });
  it('is the one workspace even if All was remembered, while only Main exists', () => {
    publish([main]);
    store.set('cache-search-scope', 'all');
    expect(body().workspace).toBe('main');
  });
  it('is left out while the workspaces are not on this device yet', () => {
    expect(body()).not.toHaveProperty('workspace');
  });
});
