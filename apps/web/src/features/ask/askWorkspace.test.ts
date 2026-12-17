import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let settled = true;
let pulled: () => void = () => undefined;
let rows: Record<string, unknown>[] = [];
let folders: Record<string, unknown>[] = [];

vi.mock('@cache/core', async (orig) => ({
  ...(await orig<typeof import('@cache/core')>()),
  firstPullSettled: () => settled,
  whenFirstPullSettled: () =>
    settled ? Promise.resolve() : new Promise<void>((r) => (pulled = r)),
}));
vi.mock('../sync/syncInstance', () => ({
  getSyncEngine: async () => ({
    rows: async (table: string) => (table === 'folders' ? folders : rows),
  }),
}));

import { resolveAskScope } from '../workspaces/searchScope';
import { forgetKeptScope, keptScope, rememberKeptScope, scopeFor } from './askScope';
import { init } from './askRunsFixtures';
import { requestOf } from './askDrive';

const wsRow = (id: string, isMain = false) => ({
  id,
  name: id,
  is_main: isMain,
  position: 0,
  deleted_at: null,
  deleted_contents: null,
  created_at: '2026-01-01',
  updated_at: '2026-01-01',
});

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  settled = true;
  rows = [];
  folders = [];
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  });
});
afterEach(() => vi.unstubAllGlobals());

const everywhere = { workspace: null, folder: null };
const at = (workspace: string | null, folder: string | null = null) => ({ workspace, folder });
const body = (scope?: { workspace: string | null; folder: string | null }) =>
  requestOf(init({ scope }), { tools: [], skipped: [] });

describe('the place an Ask, Find or Research request carries', () => {
  it('is the workspace it was asked in', () => {
    expect(body(at('matro')).workspace).toBe('matro');
  });
  it('is left out when it was asked of every workspace', () => {
    expect(body(everywhere)).not.toHaveProperty('workspace');
    expect(body(everywhere)).not.toHaveProperty('folder');
  });
  it('is left out for a run that never recorded one', () => {
    expect(body()).not.toHaveProperty('workspace');
  });
  it('adds the folder it was asked in, with its workspace', () => {
    const request = body(at('school', 'maths'));
    expect(request.workspace).toBe('school');
    expect(request.folder).toBe('maths');
  });
});

const folderRow = (id: string, parent: string | null = null, deleted: string | null = null) => ({
  id,
  workspace_id: 'matro',
  parent_id: parent,
  name: id,
  deleted_at: deleted,
  deleted_contents: null,
  created_at: '2026-01-01',
  updated_at: '2026-01-01',
});
describe('resolveAskScope', () => {
  it('is the remembered workspace even before any workspace row is on this device', async () => {
    store.set('cache-workspace', 'matro');
    expect(await resolveAskScope()).toEqual(at('matro'));
  });
  it('is Main when the rows are there and nothing was remembered', async () => {
    rows = [wsRow('main', true), wsRow('matro')];
    expect(await resolveAskScope()).toEqual(at('main'));
  });
  it('is every workspace when All was chosen', async () => {
    rows = [wsRow('main', true), wsRow('matro')];
    store.set('cache-workspace', 'matro');
    store.set('cache-search-scope', 'all');
    expect(await resolveAskScope()).toEqual(everywhere);
  });
  it('is the one workspace while only Main exists, even if All was remembered', async () => {
    rows = [wsRow('main', true)];
    store.set('cache-search-scope', 'all');
    expect(await resolveAskScope()).toEqual(at('main'));
  });
  it('waits for the first pull instead of going out unscoped', async () => {
    settled = false;
    let done: unknown;
    const asking = resolveAskScope().then((s) => (done = s));
    await new Promise((r) => setTimeout(r, 5));
    expect(done).toBeUndefined();
    rows = [wsRow('main', true)];
    settled = true;
    pulled();
    await asking;
    expect(done).toEqual(at('main'));
  });
  it('reads the choice at the moment of asking, not after the wait', async () => {
    settled = false;
    store.set('cache-workspace', 'matro');
    store.set('cache-search-scope', 'all');
    const asking = resolveAskScope();
    store.set('cache-search-scope', 'this');
    settled = true;
    pulled();
    expect(await asking).toEqual(everywhere);
  });
  describe('in a folder', () => {
    beforeEach(() => {
      rows = [wsRow('main', true), wsRow('matro')];
      folders = [folderRow('maths'), folderRow('algebra', 'maths')];
      store.set('cache-workspace', 'matro');
      store.set('cache-folder', 'algebra');
    });
    it('is the folder when This folder was chosen', async () => {
      store.set('cache-search-scope', 'folder');
      expect(await resolveAskScope()).toEqual(at('matro', 'algebra'));
    });
    it('is the whole workspace when This workspace was chosen inside a folder', async () => {
      expect(await resolveAskScope()).toEqual(at('matro'));
    });
    it('is the folder above one that was deleted', async () => {
      store.set('cache-search-scope', 'folder');
      folders = [folderRow('maths'), folderRow('algebra', 'maths', '2026-02-01')];
      expect(await resolveAskScope()).toEqual(at('matro', 'maths'));
    });
    it('waits for the pull while the folder is not on this device yet', async () => {
      store.set('cache-search-scope', 'folder');
      folders = [];
      settled = false;
      let done: unknown;
      const asking = resolveAskScope().then((s) => (done = s));
      await new Promise((r) => setTimeout(r, 5));
      expect(done).toBeUndefined();
      folders = [folderRow('maths'), folderRow('algebra', 'maths')];
      settled = true;
      pulled();
      await asking;
      expect(done).toEqual(at('matro', 'algebra'));
    });
  });
});

describe('the scope a question keeps', () => {
  it('is the given one, even every workspace', async () => {
    store.set('cache-workspace', 'matro');
    expect(await scopeFor(everywhere)).toEqual(everywhere);
    expect(await scopeFor(at('other', 'f'))).toEqual(at('other', 'f'));
  });
  it("is a kept question's own, whatever workspace is shown when it is sent", async () => {
    store.set('cache-workspace', 'matro');
    rememberKeptScope('k1', at('main'));
    expect(await scopeFor(undefined, 'k1')).toEqual(at('main'));
    rememberKeptScope('k2', everywhere);
    expect(await scopeFor(undefined, 'k2')).toEqual(everywhere);
    rememberKeptScope('k3', at('school', 'maths'));
    expect(await scopeFor(undefined, 'k3')).toEqual(at('school', 'maths'));
  });
  it('reads one kept before folders, when a scope was only a workspace id or null', async () => {
    store.set('cache-ai-kept-scope', JSON.stringify({ k1: 'main', k2: null }));
    expect(keptScope('k1')).toEqual(at('main'));
    expect(keptScope('k2')).toEqual(everywhere);
  });
  it('is the scope in force now for a question kept before scopes were recorded', async () => {
    store.set('cache-workspace', 'matro');
    expect(await scopeFor(undefined, 'unknown')).toEqual(at('matro'));
  });
  it('is forgotten once the kept question has gone out', () => {
    rememberKeptScope('k1', at('main'));
    forgetKeptScope('k1');
    expect(keptScope('k1')).toBeUndefined();
  });
});
