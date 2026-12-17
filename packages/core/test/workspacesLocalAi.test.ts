import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetVectors } from '../src/ai/own/cache';
import { setOwnCopyProvider } from '../src/ai/own/copy';
import { localSearchItems } from '../src/ai/own/items';
import { localPieces } from '../src/ai/own/pieces';
import { runLocal } from '../src/ai/localAsk';
import { localTotal } from '../src/ai/localSources';
import { createMemoryStore } from '../src/sync/memoryStore';
import type { SyncTable, ViewRow } from '../src/sync/types';

const row = (id: string, over: Record<string, unknown> = {}): ViewRow =>
  ({
    id,
    title: `Title ${id}`,
    body: `storage notes of ${id}`,
    updated_at: '2026-11-01T10:00:00Z',
    trashed_at: null,
    ai_excluded: false,
    pending: false,
    base: null,
    snapshot: null,
    ...over,
  }) as ViewRow;

const space = (id: string, over: Record<string, unknown> = {}) =>
  row(id, { name: id, is_main: false, position: 1, deleted_at: null, ...over });

let rows: Record<SyncTable, ViewRow[]>;

beforeEach(() => {
  const data: Record<string, string> = {};
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => void (data[k] = v),
    removeItem: (k: string) => void delete data[k],
  });
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('no', { status: 500 })),
  );
  rows = {
    notes: [
      row('old'), // saved before workspaces: Main
      row('main', { workspace_id: 'main' }),
      row('work', { workspace_id: 'work' }),
      row('moved', { workspace_id: 'gone-move' }),
      row('trashed', { workspace_id: 'gone-trash' }),
      row('kept', { workspace_id: 'work', ai_excluded: true }),
    ],
    docs: [row('doc', { workspace_id: 'work' })],
    workspaces: [
      space('main', { is_main: true, position: 0 }),
      space('work'),
      space('gone-move', { deleted_at: 'd', deleted_contents: 'move' }),
      space('gone-trash', { deleted_at: 'd', deleted_contents: 'trash' }),
    ],
    folders: [],
    images: [],
  };
  setOwnCopyProvider(async () => ({ store: createMemoryStore(), rows: async (t) => rows[t] }));
  forgetVectors();
});
afterEach(() => {
  vi.unstubAllGlobals();
  setOwnCopyProvider(async () => null);
});

const ids = (list: { id: string }[]) => [...new Set(list.map((p) => p.id))].sort();

describe('local pieces in a workspace', () => {
  it('reads every workspace without a scope, but not what a delete already trashed', async () => {
    const out = await localPieces('storage', { limit: 24 });
    expect(ids(out)).toEqual(['doc', 'main', 'moved', 'old', 'work']);
  });

  it('reads one workspace, Main including old rows and what a delete moved there', async () => {
    expect(ids(await localPieces('storage', { limit: 24, scope: 'work' }))).toEqual([
      'doc',
      'work',
    ]);
    expect(ids(await localPieces('storage', { limit: 24, scope: 'main' }))).toEqual([
      'main',
      'moved',
      'old',
    ]);
  });

  it('finds nothing in a workspace that does not exist', async () => {
    expect(await localPieces('storage', { limit: 24, scope: 'nowhere' })).toEqual([]);
  });
});

describe('local search and the count in a workspace', () => {
  it('searches words in one workspace, kept-out items included as on the server', async () => {
    const all = await localSearchItems('storage', 20);
    expect(ids(all.results)).toEqual(['doc', 'kept', 'main', 'moved', 'old', 'work']);
    const work = await localSearchItems('storage', 20, undefined, { scope: 'work' });
    expect(ids(work.results)).toEqual(['doc', 'kept', 'work']);
  });

  it('keeps only word hits of the scope when the caller found them over everything', async () => {
    const everywhere = (await localSearchItems('storage', 20)).results;
    const work = await localSearchItems('storage', 20, everywhere, { scope: 'work' });
    expect(ids(work.results)).toEqual(['doc', 'kept', 'work']);
    const trashed = { ...everywhere[0]!, id: 'trashed', kind: 'note' as const };
    const none = await localSearchItems('storage', 20, [trashed], { scope: null });
    expect(none.results).toEqual([]);
  });

  it('without the local copy keeps no word hits for a scope, and all of them without one', async () => {
    const hits = (await localSearchItems('storage', 20)).results;
    setOwnCopyProvider(async () => null);
    expect((await localSearchItems('storage', 20, hits, { scope: 'work' })).results).toEqual([]);
    expect((await localSearchItems('storage', 20, hits)).results).toEqual(hits);
  });

  it('counts what AI may read there', async () => {
    expect(await localTotal()).toBe(5);
    expect(await localTotal('work')).toBe(2);
    expect(await localTotal('main')).toBe(3);
  });

  it('runs Find on the one workspace', async () => {
    const events: { t: string; total?: number; items?: { title: string }[] }[] = [];
    await runLocal(
      {
        mode: 'find',
        q: 'storage',
        history: [],
        contextK: 8,
        think: 'off',
        about: undefined,
        url: 'http://localhost:11434',
        model: 'm',
        thinks: false,
        web: false,
        tools: false,
        workspace: 'work',
      },
      (e) => events.push(e as never),
      new AbortController().signal,
    );
    expect(events.find((e) => e.t === 'searched')?.total).toBe(2);
    const sources = events.find((e) => e.t === 'sources')?.items ?? [];
    expect(sources.map((s) => s.title).sort()).toEqual(['Title doc', 'Title work']);
  });
});
