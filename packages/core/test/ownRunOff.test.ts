import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryStore } from '../src/sync/memoryStore';
import type { LocalStore } from '../src/sync/localStore';
import type { RemoteFull, RemoteLight, VectorRemote } from '../src/ai/own/sync';
import type { SyncTable, ViewRow } from '../src/sync/types';
import { OWN_EMBED_DIMS } from '../src/ai/own/vectors';

// the app listens to other tabs through window events; capture what the module registers
const storageListeners: ((e: { key: string }) => void)[] = [];
let data: Record<string, string>;
vi.stubGlobal('addEventListener', (type: string, fn: (e: { key: string }) => void) => {
  if (type === 'storage') storageListeners.push(fn);
});
vi.stubGlobal('removeEventListener', () => undefined);

const { setOwnCopyProvider } = await import('../src/ai/own/copy');
const { dropLocalVectors, runVectorSync } = await import('../src/ai/own/run');
const { readOwnOllama, writeOwnOllama } = await import('../src/ai/own/settings');

const vec = `[${Array.from({ length: OWN_EMBED_DIMS }, (_, i) => (i === 0 ? 1 : 0)).join(',')}]`;
const KEY = 'cache-ai-own';

let store: LocalStore;
let gate: { release: () => void; reached: Promise<void> };
let fetched: SyncTable[];

const row = (id: string) =>
  ({
    id,
    title: id,
    body: id,
    updated_at: '',
    trashed_at: null,
    ai_excluded: false,
  }) as unknown as ViewRow;

function fakeRemote(): VectorRemote {
  const light: RemoteLight[] = [
    { table: 'notes', id: 'a', chunk: 0, hash: 'h' },
    { table: 'docs', id: 'd', chunk: 0, hash: 'h' },
  ];
  return {
    list: async () => light,
    fetch: async (table, ids) => {
      fetched.push(table);
      // the first batch is held until the test lets it go
      if (table === 'notes') await gate.reached.then(() => undefined);
      return light
        .filter((l) => l.table === table && ids.includes(l.id))
        .map((l): RemoteFull => ({ ...l, heading: '', content: l.id, vector: vec }));
    },
  };
}

beforeEach(() => {
  data = {};
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => void (data[k] = v),
    removeItem: (k: string) => void delete data[k],
  });
  store = createMemoryStore();
  setOwnCopyProvider(async () => ({
    store,
    rows: async (t) => (t === 'notes' ? [row('a')] : [row('d')]),
  }));
  fetched = [];
  let release!: () => void;
  const reached = new Promise<void>((r) => (release = r));
  gate = { release, reached };
  writeOwnOllama({ on: true, searchModel: 'embeddinggemma' });
});

const empty = async () => ({
  pieces: (await store.getPieces()).length,
  items: (await store.getPieceItems()).length,
});

describe('turning the setting off while the vectors sync', () => {
  it('leaves none behind, in this tab', async () => {
    const run = runVectorSync({ remote: fakeRemote() });
    await vi.waitFor(() => expect(fetched).toEqual(['notes']));
    writeOwnOllama({ on: false });
    gate.release();
    await run;
    await vi.waitFor(async () => expect(await empty()).toEqual({ pieces: 0, items: 0 }));
    expect(fetched).toEqual(['notes']);
  });

  it('leaves none behind when another tab turned it off', async () => {
    const run = runVectorSync({ remote: fakeRemote() });
    await vi.waitFor(() => expect(fetched).toEqual(['notes']));
    // another tab wrote the setting: this tab only hears the storage event
    data[KEY] = JSON.stringify({ ...readOwnOllama(), on: false });
    storageListeners.forEach((fn) => fn({ key: KEY }));
    gate.release();
    await run;
    await vi.waitFor(async () => expect(await empty()).toEqual({ pieces: 0, items: 0 }));
    expect(fetched).toEqual(['notes']);
  });

  it('does not write a batch that arrives after the setting went off, even without any event', async () => {
    const run = runVectorSync({ remote: fakeRemote() });
    await vi.waitFor(() => expect(fetched).toEqual(['notes']));
    data[KEY] = JSON.stringify({ ...readOwnOllama(), on: false });
    gate.release();
    await run;
    expect(await empty()).toEqual({ pieces: 0, items: 0 });
  });

  it('removes vectors that are there while the setting is off (start-up)', async () => {
    gate.release();
    await runVectorSync({ remote: fakeRemote() });
    data[KEY] = JSON.stringify({ ...readOwnOllama(), on: false });
    expect((await empty()).pieces).toBeGreaterThan(0);
    await dropLocalVectors();
    expect(await empty()).toEqual({ pieces: 0, items: 0 });
  });
});
