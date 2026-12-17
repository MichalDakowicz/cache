import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetVectors } from '../src/ai/own/cache';
import { chunkCacheSize, chunkScope, sourceHash } from '../src/ai/own/chunks';
import { localSearchItems } from '../src/ai/own/items';
import { setOwnCopyProvider } from '../src/ai/own/copy';
import { localPieces } from '../src/ai/own/pieces';
import { writeOwnOllama } from '../src/ai/own/settings';
import { OWN_EMBED_DIMS, normalise } from '../src/ai/own/vectors';
import { createMemoryStore } from '../src/sync/memoryStore';
import type { LocalStore } from '../src/sync/localStore';
import type { ContentTable, SyncTable, ViewRow } from '../src/sync/types';

const MODEL = 'embeddinggemma';

const axis0 = (): Float32Array => {
  const v = new Float32Array(OWN_EMBED_DIMS);
  v[0] = 1;
  return normalise(v);
};

const row = (id: string, over: Record<string, unknown> = {}): ViewRow =>
  ({
    id,
    title: `Title ${id}`,
    body: '',
    updated_at: '2026-11-01T10:00:00Z',
    trashed_at: null,
    ai_excluded: false,
    pinned: false,
    pending: false,
    base: null,
    snapshot: null,
    ...over,
  }) as ViewRow;

let store: LocalStore;
let rows: Record<SyncTable, ViewRow[]>;
let data: Record<string, string>;

async function sync(table: ContentTable, id: string, content: string) {
  const r = rows[table].find((x) => x.id === id)!;
  const hash = await sourceHash(`${table}:${id}`, String(r.title), String(r.body));
  await store.writePieces(table, id, { table, id, hash, model: MODEL, pieces: 1 }, [
    { table, id, chunk: 0, heading: '', content, vector: axis0() },
  ]);
}

beforeEach(() => {
  data = {};
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => void (data[k] = v),
    removeItem: (k: string) => void delete data[k],
  });
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify({ embeddings: [Array.from(axis0())] }))),
  );
  store = createMemoryStore();
  rows = { notes: [], docs: [], workspaces: [], folders: [], images: [] };
  setOwnCopyProvider(async () => ({ store, rows: async (t) => rows[t] }));
  forgetVectors();
});
afterEach(() => {
  vi.unstubAllGlobals();
  setOwnCopyProvider(async () => null);
});

describe('localPieces words over the whole local copy', () => {
  it('finds notes and docs by words before any vector or search model exists', async () => {
    writeOwnOllama({ on: true });
    const long = `# Backups\n\n${'filler words here. '.repeat(200)}\n\n## Restore\n\nthe zebra procedure`;
    rows.notes = [row('n', { body: 'nightly dumps go to the storage box' })];
    rows.docs = [row('d', { title: 'Runbook', body: long })];
    const note = await localPieces('storage', { limit: 8 });
    expect(note.map((p) => p.id)).toEqual(['n']);
    expect(note[0]).toMatchObject({ table: 'notes', distance: null });
    const doc = await localPieces('zebra', { limit: 8 });
    expect(doc).toHaveLength(1);
    expect(doc[0]).toMatchObject({
      table: 'docs',
      id: 'd',
      title: 'Runbook',
      heading: 'Backups › Restore',
    });
  });

  it('finds an item edited after the sync by its new words, not by the stale vectors', async () => {
    writeOwnOllama({ on: true, searchModel: MODEL });
    rows.notes = [row('n', { body: 'old text about giraffes' })];
    await sync('notes', 'n', 'old text about giraffes');
    expect((await localPieces('giraffes', { limit: 8 })).map((p) => p.id)).toEqual(['n']);

    rows.notes = [row('n', { body: 'new text about okapis' })];
    expect(await localPieces('giraffes', { limit: 8 })).toEqual([]);
    const fresh = await localPieces('okapis', { limit: 8 });
    expect(fresh.map((p) => p.id)).toEqual(['n']);
    expect(fresh[0]).toMatchObject({ content: 'new text about okapis', distance: null });
  });

  it('keeps meaning for an item whose synced pieces are current', async () => {
    writeOwnOllama({ on: true, searchModel: MODEL });
    rows.notes = [row('n', { body: 'plain words' })];
    await sync('notes', 'n', 'plain words');
    const out = await localPieces('unrelated', { limit: 8 });
    expect(out.map((p) => p.id)).toEqual(['n']);
    expect(out[0]!.distance).toBeLessThan(0.01);
  });

  it('never returns trashed or kept-out items, synced or not', async () => {
    writeOwnOllama({ on: true, searchModel: MODEL });
    rows.notes = [
      row('ok', { body: 'storage one' }),
      row('kept', { body: 'storage two', ai_excluded: true }),
      row('gone', { body: 'storage three', trashed_at: '2026-11-02T00:00:00Z' }),
      row('syncedkept', { body: 'storage four', ai_excluded: true }),
    ];
    await sync('notes', 'syncedkept', 'storage four');
    const out = await localPieces('storage', { limit: 8, aboutId: { table: 'notes', id: 'kept' } });
    expect(out.map((p) => p.id)).toEqual(['ok']);
  });

  it('drops the chunk cache with forgetVectors()', async () => {
    writeOwnOllama({ on: true });
    rows.notes = [row('n', { body: 'storage box' })];
    await localPieces('storage', { limit: 8 });
    expect(chunkCacheSize()).toBe(1);
    forgetVectors();
    expect(chunkCacheSize()).toBe(0);
  });

  it('chunks an item once per exact text', async () => {
    writeOwnOllama({ on: true });
    rows.notes = [row('n', { body: 'storage box' })];
    await localPieces('storage', { limit: 8 });
    await localPieces('box', { limit: 8 });
    expect(chunkCacheSize()).toBe(1);
    rows.notes = [];
    await localPieces('box', { limit: 8 });
    expect(chunkCacheSize()).toBe(0);
  });
});

describe('word pieces are made only for Ask and Research', () => {
  it('Ctrl K and Find chunk nothing; Ask does', async () => {
    writeOwnOllama({ on: true });
    rows.notes = [row('n', { body: 'storage box' })];
    await localSearchItems('storage', 5);
    expect(chunkCacheSize()).toBe(0);
    await localPieces('storage', { limit: 8 });
    expect(chunkCacheSize()).toBe(1);
  });
});

describe('the chunk cache and a wipe', () => {
  it('is not refilled by a read that began before the wipe', () => {
    const scope = chunkScope(store);
    scope.pieces('notes:n', 'T', 'storage box');
    expect(chunkCacheSize()).toBe(1);
    forgetVectors();
    scope.pieces('notes:m', 'T', 'more text');
    expect(chunkCacheSize()).toBe(0);
  });

  it('starts empty for another copy', () => {
    chunkScope(store).pieces('notes:n', 'T', 'storage box');
    chunkScope({}).keep(new Set());
    expect(chunkCacheSize()).toBe(0);
  });
});
