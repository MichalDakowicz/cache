import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let settled = true;
let pulled: () => void = () => undefined;
let rows: Record<string, unknown>[] = [];

vi.mock('@cache/core', async (orig) => ({
  ...(await orig<typeof import('@cache/core')>()),
  firstPullSettled: () => settled,
  whenFirstPullSettled: () =>
    settled ? Promise.resolve() : new Promise<void>((r) => (pulled = r)),
}));
vi.mock('../sync/syncInstance', () => ({
  getSyncEngine: async () => ({ rows: async () => rows }),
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
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  });
});
afterEach(() => vi.unstubAllGlobals());

const body = (workspace?: string | null) =>
  requestOf(init({ workspace }), { tools: [], skipped: [] });

describe('the workspace an Ask, Find or Research request carries', () => {
  it('is the one it was asked in', () => {
    expect(body('matro').workspace).toBe('matro');
  });
  it('is left out when it was asked of every workspace', () => {
    expect(body(null)).not.toHaveProperty('workspace');
  });
  it('is left out for a run that never recorded one', () => {
    expect(body()).not.toHaveProperty('workspace');
  });
});

describe('resolveAskScope', () => {
  it('is the remembered workspace even before any workspace row is on this device', async () => {
    store.set('cache-workspace', 'matro');
    expect(await resolveAskScope()).toBe('matro');
  });
  it('is Main when the rows are there and nothing was remembered', async () => {
    rows = [wsRow('main', true), wsRow('matro')];
    expect(await resolveAskScope()).toBe('main');
  });
  it('is every workspace when All was chosen', async () => {
    rows = [wsRow('main', true), wsRow('matro')];
    store.set('cache-workspace', 'matro');
    store.set('cache-search-scope', 'all');
    expect(await resolveAskScope()).toBeNull();
  });
  it('is the one workspace while only Main exists, even if All was remembered', async () => {
    rows = [wsRow('main', true)];
    store.set('cache-search-scope', 'all');
    expect(await resolveAskScope()).toBe('main');
  });
  it('waits for the first pull instead of going out unscoped', async () => {
    settled = false;
    let done: string | null | undefined;
    const asking = resolveAskScope().then((s) => (done = s));
    await new Promise((r) => setTimeout(r, 5));
    expect(done).toBeUndefined();
    rows = [wsRow('main', true)];
    settled = true;
    pulled();
    await asking;
    expect(done).toBe('main');
  });
  it('reads the choice at the moment of asking, not after the wait', async () => {
    settled = false;
    store.set('cache-workspace', 'matro');
    store.set('cache-search-scope', 'all');
    const asking = resolveAskScope();
    store.set('cache-search-scope', 'this');
    settled = true;
    pulled();
    expect(await asking).toBeNull();
  });
});

describe('the scope a question keeps', () => {
  it('is the given one, even every workspace', async () => {
    store.set('cache-workspace', 'matro');
    expect(await scopeFor(null)).toBeNull();
    expect(await scopeFor('other')).toBe('other');
  });
  it("is a kept question's own, whatever workspace is shown when it is sent", async () => {
    store.set('cache-workspace', 'matro');
    rememberKeptScope('k1', 'main');
    expect(await scopeFor(undefined, 'k1')).toBe('main');
    rememberKeptScope('k2', null);
    expect(await scopeFor(undefined, 'k2')).toBeNull();
  });
  it('is the scope in force now for a question kept before scopes were recorded', async () => {
    store.set('cache-workspace', 'matro');
    expect(await scopeFor(undefined, 'unknown')).toBe('matro');
  });
  it('is forgotten once the kept question has gone out', () => {
    rememberKeptScope('k1', 'main');
    forgetKeptScope('k1');
    expect(keptScope('k1')).toBeUndefined();
  });
});
