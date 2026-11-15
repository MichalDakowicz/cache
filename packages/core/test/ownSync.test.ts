import { describe, expect, it, vi } from 'vitest';
import { createMemoryStore } from '../src/sync/memoryStore';
import {
  batches,
  planSync,
  syncVectors,
  type RemoteFull,
  type RemoteLight,
  type VectorRemote,
} from '../src/ai/own/sync';
import { OWN_EMBED_DIMS } from '../src/ai/own/vectors';

const light = (
  id: string,
  chunk = 0,
  hash = 'h1',
  table: 'notes' | 'docs' = 'notes',
): RemoteLight => ({
  table,
  id,
  chunk,
  hash,
});
const vec = (fill: number): string =>
  `[${Array.from({ length: OWN_EMBED_DIMS }, (_, i) => (i === 0 ? fill : 0)).join(',')}]`;
const full = (l: RemoteLight): RemoteFull => ({
  ...l,
  heading: `H${l.chunk}`,
  content: `text ${l.id} ${l.chunk}`,
  vector: vec(1),
});

const item = (
  id: string,
  hash = 'h1',
  model = 'embeddinggemma',
  table: 'notes' | 'docs' = 'notes',
  pieces = 1,
) => ({
  table,
  id,
  hash,
  model,
  pieces,
});

describe('planSync', () => {
  const eligible = new Set(['notes:a', 'notes:b', 'docs:d']);

  it('fetches what is new or changed, keeps what matches, drops what the server lost', () => {
    const plan = planSync(
      [light('a', 0), light('a', 1), light('b', 0, 'h2'), light('d', 0, 'h1', 'docs')],
      [item('a', 'h1', 'embeddinggemma', 'notes', 2), item('b', 'old'), item('gone')],
      'embeddinggemma',
      eligible,
    );
    expect(plan.ready).toBe(1);
    expect(plan.fetch).toEqual([
      { table: 'notes', id: 'b', pieces: 1 },
      { table: 'docs', id: 'd', pieces: 1 },
    ]);
    expect(plan.drop).toEqual([{ table: 'notes', id: 'gone' }]);
  });

  it('never keeps items that are kept out, trashed or unknown to this copy', () => {
    const plan = planSync(
      [light('a'), light('kept-out'), light('unknown')],
      [item('kept-out'), item('a')],
      'embeddinggemma',
      new Set(['notes:a']),
    );
    expect(plan.fetch).toEqual([]);
    expect(plan.drop).toEqual([{ table: 'notes', id: 'kept-out' }]);
    expect(plan.ready).toBe(1);
  });

  it('fetches again when the server cut the item into another number of pieces', () => {
    const plan = planSync([light('a', 0), light('a', 1)], [item('a')], 'embeddinggemma', eligible);
    expect(plan.fetch).toEqual([{ table: 'notes', id: 'a', pieces: 2 }]);
    expect(plan.ready).toBe(0);
  });

  it('fetches again when the search model changed', () => {
    const plan = planSync([light('a')], [item('a', 'h1', 'old-model')], 'embeddinggemma', eligible);
    expect(plan.fetch).toHaveLength(1);
    expect(plan.ready).toBe(0);
  });
});

describe('batches', () => {
  it('splits by 50 ids and about 300 pieces, one table per request', () => {
    const many = Array.from({ length: 120 }, (_, i) => ({
      table: 'notes' as const,
      id: `n${i}`,
      pieces: 1,
    }));
    expect(batches(many).map((b) => b.ids.length)).toEqual([50, 50, 20]);

    const long = Array.from({ length: 4 }, (_, i) => ({
      table: 'docs' as const,
      id: `d${i}`,
      pieces: 120,
    }));
    expect(batches([...many.slice(0, 2), ...long]).map((b) => [b.table, b.ids.length])).toEqual([
      ['notes', 2],
      ['docs', 2],
      ['docs', 2],
    ]);
  });
});

function fakeRemote(rows: RemoteLight[]): VectorRemote & { fetches: string[][] } {
  const fetches: string[][] = [];
  return {
    fetches,
    list: async () => rows,
    fetch: async (table, ids) => {
      fetches.push(ids);
      return rows.filter((r) => r.table === table && ids.includes(r.id)).map(full);
    },
  };
}

describe('syncVectors', () => {
  it('downloads missing items as unit vectors, reports progress and skips what is current', async () => {
    const store = createMemoryStore();
    const rows = [light('a', 0), light('a', 1), light('b', 0)];
    const remote = fakeRemote(rows);
    const progress = vi.fn();
    const deps = {
      store,
      remote,
      model: 'embeddinggemma',
      eligible: async () => new Set(['notes:a', 'notes:b']),
      changed: vi.fn(async () => undefined),
      progress,
    };

    const first = await syncVectors(deps);
    expect(first).toEqual({ fetched: 2, dropped: 0 });
    expect(progress.mock.calls.map((c) => c.join('/'))).toEqual(['0/2', '1/2', '2/2']);
    const pieces = await store.getPieces();
    expect(pieces).toHaveLength(3);
    expect(pieces[0]!.vector[0]).toBeCloseTo(1, 6);
    expect(await store.getPieceItems()).toHaveLength(2);

    remote.fetches.length = 0;
    expect(await syncVectors(deps)).toEqual({ fetched: 0, dropped: 0 });
    expect(remote.fetches).toEqual([]);
  });

  it('drops an item that was kept out, and does not write one that became kept out meanwhile', async () => {
    const store = createMemoryStore();
    await store.writePieces('notes', 'old', item('old'), [
      {
        table: 'notes',
        id: 'old',
        chunk: 0,
        heading: '',
        content: 'x',
        vector: new Float32Array(2),
      },
    ]);
    const remote = fakeRemote([light('old'), light('late')]);
    let calls = 0;
    const result = await syncVectors({
      store,
      remote,
      model: 'embeddinggemma',
      // `old` is kept out from the start; `late` is fine when planned, kept out once it came down
      eligible: async () => (++calls === 1 ? new Set(['notes:late']) : new Set()),
      changed: async () => undefined,
    });
    expect(result).toEqual({ fetched: 0, dropped: 1 });
    expect(await store.getPieces()).toEqual([]);
    expect(await store.getPieceItems()).toEqual([]);
  });

  it('ignores rows whose vector is not the right width', async () => {
    const store = createMemoryStore();
    const remote: VectorRemote = {
      list: async () => [light('a')],
      fetch: async () => [{ ...full(light('a')), vector: '[1,2,3]' }],
    };
    const result = await syncVectors({
      store,
      remote,
      model: 'embeddinggemma',
      eligible: async () => new Set(['notes:a']),
      changed: async () => undefined,
    });
    expect(result.fetched).toBe(0);
    expect(await store.getPieces()).toEqual([]);
  });

  it('stops between items when aborted', async () => {
    const store = createMemoryStore();
    const ctl = new AbortController();
    const remote = fakeRemote([light('a'), light('b')]);
    const result = await syncVectors({
      store,
      remote,
      model: 'embeddinggemma',
      eligible: async () => new Set(['notes:a', 'notes:b']),
      changed: async () => undefined,
      progress: (done) => {
        if (done === 1) ctl.abort();
      },
      signal: ctl.signal,
    });
    expect(result.fetched).toBe(1);
  });
});

describe('syncVectors and an abort', () => {
  it('hands its signal to the listing and to each download', async () => {
    const signals: (AbortSignal | undefined)[] = [];
    const remote: VectorRemote = {
      list: async (_m, signal) => {
        signals.push(signal);
        return [light('a')];
      },
      fetch: async (_t, _i, _m, signal) => {
        signals.push(signal);
        return [full(light('a'))];
      },
    };
    const ctl = new AbortController();
    await syncVectors({
      store: createMemoryStore(),
      remote,
      model: 'embeddinggemma',
      eligible: async () => new Set(['notes:a']),
      changed: async () => undefined,
      signal: ctl.signal,
    });
    expect(signals).toEqual([ctl.signal, ctl.signal]);
  });
});
