import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetVectors } from '../src/ai/own/cache';
import { sourceHash } from '../src/ai/own/chunks';
import { setOwnCopyProvider } from '../src/ai/own/copy';
import { localSearchItems } from '../src/ai/own/items';
import { localPieces } from '../src/ai/own/pieces';
import { dropLocalVectors, pruneVectors } from '../src/ai/own/run';
import { readOwnOllama, writeOwnOllama } from '../src/ai/own/settings';
import { createMemoryStore } from '../src/sync/memoryStore';
import type { LocalStore } from '../src/sync/localStore';
import type { ContentTable, SyncTable, ViewRow } from '../src/sync/types';
import { OWN_EMBED_DIMS, normalise } from '../src/ai/own/vectors';

const MODEL = 'embeddinggemma';

/** A unit vector that points mostly along axis `axis`, a little along `tilt`. */
const unit = (axis: number, tilt = -1): Float32Array => {
  const v = new Float32Array(OWN_EMBED_DIMS);
  v[axis] = 1;
  if (tilt >= 0) v[tilt] = 0.2;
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
let embedCalls: number;
let embedAnswer: () => Response;

/** The hash the server stored for the row as the local copy has it. */
async function hashOf(table: ContentTable, id: string): Promise<string> {
  const r = rows[table].find((x) => x.id === id)!;
  return sourceHash(`${table}:${id}`, String(r.title), String(r.body));
}

async function put(
  table: ContentTable,
  id: string,
  contents: [string, Float32Array][],
  model = MODEL,
) {
  await store.writePieces(
    table,
    id,
    { table, id, hash: await hashOf(table, id), model, pieces: contents.length },
    contents.map(([content, vector], chunk) => ({
      table,
      id,
      chunk,
      heading: `H${chunk}`,
      content,
      vector,
    })),
  );
}

beforeEach(async () => {
  data = {};
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => void (data[k] = v),
    removeItem: (k: string) => void delete data[k],
  });
  embedCalls = 0;
  embedAnswer = () =>
    new Response(JSON.stringify({ embeddings: [Array.from(unit(0))] }), { status: 200 });
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      embedCalls += 1;
      return embedAnswer();
    }),
  );
  writeOwnOllama({ on: true, searchModel: MODEL });
  store = createMemoryStore();
  rows = {
    notes: [
      row('a', { body: 'storage box notes' }),
      row('kept', { body: 'storage secrets', ai_excluded: true }),
      row('trash', { body: 'storage old', trashed_at: '2026-11-02T00:00:00Z' }),
      row('far', { body: 'something else' }),
      row('meaning', { body: 'disks for the box' }),
    ],
    docs: [],
    workspaces: [],
    folders: [],
    images: [],
  };
  setOwnCopyProvider(async () => ({ store, rows: async (t) => rows[t] }));
  forgetVectors();
  await put('notes', 'a', [['backups to the storage box', unit(0, 1)]]);
  await put('notes', 'kept', [['storage secrets', unit(0)]]);
  await put('notes', 'trash', [['storage old', unit(0)]]);
  await put('notes', 'far', [['something else', unit(5)]]);
  await put('notes', 'meaning', [['disk models', unit(0, 2)]]);
});
afterEach(() => {
  vi.unstubAllGlobals();
  setOwnCopyProvider(async () => null);
});

describe('localPieces', () => {
  it('fuses words and meaning, and never returns kept-out or trashed items', async () => {
    const out = await localPieces('storage', { limit: 8 });
    expect(out.map((p) => p.id)).toEqual(['a', 'meaning']);
    expect(out[0]).toMatchObject({
      title: 'Title a',
      heading: 'H0',
      content: 'backups to the storage box',
    });
    expect(out[0]!.distance).toBeLessThan(0.1);
    expect(out[0]!.score).toBeGreaterThan(out[1]!.score);
    expect(out[1]!.score).toBeCloseTo(1 / 62, 10);
  });

  it('drops a meaning match at 0.68 or further', async () => {
    const out = await localPieces('storage', { limit: 8 });
    expect(out.map((p) => p.id)).not.toContain('far');
  });

  it('puts the item the question is about first, even without a match', async () => {
    const out = await localPieces('storage', { limit: 8, aboutId: { table: 'notes', id: 'far' } });
    expect(out.map((p) => p.id)).toEqual(['far', 'a', 'meaning']);
  });

  it('answers by words alone when this computer cannot embed the question', async () => {
    embedAnswer = () => new Response('nope', { status: 500 });
    const out = await localPieces('storage', { limit: 8 });
    expect(out.map((p) => p.id)).toEqual(['a']);
    expect(out[0]!.distance).toBeNull();
  });

  it('embeds a question that excludes a word as it stands, like the server; Ctrl K does not', async () => {
    const out = await localPieces('storage -old', { limit: 8 });
    expect(embedCalls).toBe(1);
    expect(out.map((p) => p.id)).toContain('a');
    embedCalls = 0;
    await localSearchItems('storage -old', 8);
    expect(embedCalls).toBe(0);
  });

  it('ignores vectors made by another model', async () => {
    await put('notes', 'a', [['backups to the storage box', unit(0, 1)]], 'other-model');
    const out = await localPieces('storage', { limit: 8 });
    expect(out.map((p) => p.id)).toEqual(['a', 'meaning']);
    expect(out[0]!.distance).toBeNull();
  });

  it('forgets a note the moment the copy says it is kept out', async () => {
    rows.notes = rows.notes.map((r) => (r.id === 'a' ? { ...r, ai_excluded: true } : r));
    const out = await localPieces('storage', { limit: 8 });
    expect(out.map((p) => p.id)).not.toContain('a');
  });
});

describe('localSearchItems', () => {
  it('finds by words (kept-out items too, as on the server) and by meaning (not kept-out ones)', async () => {
    const out = await localSearchItems('storage', 8);
    expect(out.meaning).toBe(true);
    expect(out.results.map((r) => r.id).sort()).toEqual(['a', 'kept', 'meaning']);
    const byMeaning = out.results.find((r) => r.id === 'meaning');
    expect(byMeaning?.snippet).toBe('disk models');
    // `a` is found both ways, so it leads; `kept` only by words
    expect(out.results[0]!.id).toBe('a');
    expect(out.results.find((r) => r.id === 'kept')?.rank).toBeLessThan(out.results[0]!.rank);
  });

  it('gives only the words when the question could not be embedded', async () => {
    embedAnswer = () => new Response('nope', { status: 500 });
    const out = await localSearchItems('storage', 8);
    expect(out.meaning).toBe(false);
    expect(out.results.map((r) => r.id).sort()).toEqual(['a', 'kept']);
  });

  it('keeps the word results it was given', async () => {
    const out = await localSearchItems('storage', 8, []);
    expect(out.results.map((r) => r.id)).toEqual(['a', 'meaning']);
  });
});

describe('keeping vectors out of reach', () => {
  it('pruneVectors forgets trashed and kept-out items only', async () => {
    expect(await pruneVectors()).toBe(2);
    expect((await store.getPieceItems()).map((i) => i.id).sort()).toEqual(['a', 'far', 'meaning']);
  });

  it('dropLocalVectors removes everything, and turning the setting off does it at once', async () => {
    writeOwnOllama({ on: false });
    await vi.waitFor(async () => expect(await store.getPieceItems()).toEqual([]));
    expect(await store.getPieces()).toEqual([]);
    expect(readOwnOllama().on).toBe(false);
    await dropLocalVectors();
  });
});
