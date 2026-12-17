import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runLocal, type LocalRun } from '../src/ai/localAsk';
import { localPieces } from '../src/ai/own/pieces';
import { forgetVectors } from '../src/ai/own/cache';
import { sourceHash } from '../src/ai/own/chunks';
import { setOwnCopyProvider } from '../src/ai/own/copy';
import { writeOwnOllama } from '../src/ai/own/settings';
import { OWN_EMBED_DIMS, normalise } from '../src/ai/own/vectors';
import { createMemoryStore } from '../src/sync/memoryStore';
import type { LocalStore } from '../src/sync/localStore';
import type { ContentTable, SyncTable, ViewRow } from '../src/sync/types';
import type { AskEvent } from '../src/ai/types';

const MODEL = 'embeddinggemma';
const URL = 'http://127.0.0.1:11434';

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
let chatBodies: { messages: { role: string; content: string }[]; options: { num_ctx: number } }[];
let embed: () => Response;
let chat: (signal: AbortSignal | null | undefined) => Promise<Response>;

const ndjson = (...lines: object[]): Response =>
  new Response(lines.map((l) => JSON.stringify(l)).join('\n') + '\n', { status: 200 });
const answer = () =>
  ndjson(
    { message: { thinking: 'hmm' }, done: false },
    { message: { content: 'Nightly dumps ' }, done: false },
    { message: { content: '[1].' }, done: false },
    { message: { content: '' }, done: true },
  );

async function hashOf(table: ContentTable, id: string): Promise<string> {
  const r = rows[table].find((x) => x.id === id)!;
  return sourceHash(`${table}:${id}`, String(r.title), String(r.body));
}

async function put(table: ContentTable, id: string, content: string, vector: Float32Array) {
  await store.writePieces(
    table,
    id,
    { table, id, hash: await hashOf(table, id), model: MODEL, pieces: 1 },
    [{ table, id, chunk: 0, heading: 'H0', content, vector }],
  );
}

beforeEach(async () => {
  data = {};
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => void (data[k] = v),
    removeItem: (k: string) => void delete data[k],
  });
  chatBodies = [];
  embed = () =>
    new Response(JSON.stringify({ embeddings: [Array.from(unit(0))] }), { status: 200 });
  chat = async () => answer();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      if (url.endsWith('/api/embed')) return embed();
      chatBodies.push(JSON.parse(String(init.body)));
      return chat(init.signal);
    }),
  );
  writeOwnOllama({ on: true, searchModel: MODEL });
  store = createMemoryStore();
  rows = {
    notes: [
      row('a', { body: 'backups' }),
      row('kept', { body: 'secrets', ai_excluded: true }),
      row('trash', { body: 'old', trashed_at: '2026-11-02T00:00:00Z' }),
      row('meaning', { body: 'disks' }),
    ],
    docs: [],
    workspaces: [],
    folders: [],
    images: [],
  };
  setOwnCopyProvider(async () => ({ store, rows: async (t) => rows[t] }));
  forgetVectors();
  await put('notes', 'a', 'nightly backups to the storage box', unit(0, 1));
  await put('notes', 'kept', 'storage hidden secret', unit(0));
  await put('notes', 'trash', 'storage old', unit(0));
  await put('notes', 'meaning', 'disk models', unit(0, 2));
});
afterEach(() => {
  vi.unstubAllGlobals();
  setOwnCopyProvider(async () => null);
});

const base: LocalRun = {
  mode: 'ask',
  q: 'storage',
  history: [],
  contextK: 8,
  think: 'off',
  about: undefined,
  url: URL,
  model: 'llama3.2:3b',
  thinks: false,
  web: false,
  tools: false,
};

async function events(over: Partial<LocalRun> = {}, signal = new AbortController().signal) {
  const out: AskEvent[] = [];
  await runLocal({ ...base, ...over }, (e) => out.push(e), signal);
  return out;
}

describe('runLocal: Ask', () => {
  it('sends the server events in order, numbering the sources 1..N and quoting only readable notes', async () => {
    const out = await events();
    expect(out.map((e) => e.t)).toEqual([
      'searched',
      'sources',
      'writing',
      'token',
      'token',
      'done',
    ]);
    expect(out[0]).toEqual({ t: 'searched', total: 2 });
    const sources = out[1] as Extract<AskEvent, { t: 'sources' }>;
    expect(sources.items.map((s) => [s.n, s.id])).toEqual([
      [1, 'a'],
      [2, 'meaning'],
    ]);
    expect(sources.meaning).toBe(true);
    expect(out[2]).toEqual({ t: 'writing', model: 'llama3.2:3b' });
    const sent = chatBodies[0]!;
    expect(sent.messages[0]!.content).toContain('numbered 1 to 2');
    const prompt = sent.messages.map((m) => m.content).join('\n');
    expect(prompt).toContain('nightly backups');
    expect(prompt).not.toContain('hidden secret');
    expect(prompt).not.toContain('storage old');
    expect(sent.options.num_ctx).toBe(8 * 1024);
  });

  it('streams reasoning only when the model thinks and reasoning is on', async () => {
    expect((await events({ think: 'low', thinks: true })).some((e) => e.t === 'think')).toBe(true);
    expect((await events({ think: 'off', thinks: true })).some((e) => e.t === 'think')).toBe(false);
  });

  it('sends nothing numbered when nothing matched, so the answer is not from notes', async () => {
    embed = () => new Response('{}', { status: 500 });
    const out = await events({ q: 'zzzz' });
    expect(out[1]).toEqual({ t: 'sources', items: [], meaning: false });
    expect(chatBodies[0]!.messages[0]!.content).toContain('Nothing in the notes and docs matched');
    expect(out.at(-1)).toEqual({ t: 'done' });
  });

  it('refuses a question about a note kept out of AI before asking anything', async () => {
    const out = await events({ about: { kind: 'note', id: 'kept' } });
    expect(out).toEqual([{ t: 'error', code: 'server_error' }]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('puts the note a question is about first', async () => {
    const out = await events({ q: 'zzzz', about: { kind: 'note', id: 'meaning' } });
    const sources = out[1] as Extract<AskEvent, { t: 'sources' }>;
    expect(sources.items[0]).toMatchObject({ n: 1, id: 'meaning' });
  });

  it('stops when the signal aborts', async () => {
    chat = (signal) =>
      new Promise((_, reject) =>
        signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError'))),
      );
    const stop = new AbortController();
    const run = events({}, stop.signal);
    await vi.waitFor(() => expect(chatBodies.length).toBe(1));
    stop.abort();
    await expect(run).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('reports an Ollama that went away, and a model it does not have', async () => {
    chat = async () => {
      throw new TypeError('Failed to fetch');
    };
    expect((await events()).at(-1)).toEqual({ t: 'error', code: 'ollama_unreachable' });
    chat = async () => new Response('{}', { status: 404 });
    expect((await events()).at(-1)).toEqual({ t: 'error', code: 'model_missing' });
    chat = async () => ndjson({ error: 'boom' });
    expect((await events()).at(-1)).toEqual({ t: 'error', code: 'server_error' });
  });

  it('keeps the history and the question in the prompt', async () => {
    await events({ history: [{ q: 'before?', a: 'earlier answer' }] });
    const roles = chatBodies[0]!.messages.map((m) => m.role);
    expect(roles).toEqual(['system', 'user', 'assistant', 'user']);
  });
});

describe('runLocal: Find', () => {
  it('ends after the sources, without asking the model', async () => {
    const out = await events({ mode: 'find' });
    expect(out.map((e) => e.t)).toEqual(['searched', 'sources', 'done']);
    expect(chatBodies).toHaveLength(0);
    expect((out[1] as Extract<AskEvent, { t: 'sources' }>).meaning).toBe(true);
  });

  it('says meaning did not take part when this computer could not embed the question', async () => {
    embed = () => new Response('{}', { status: 500 });
    const out = await events({ mode: 'find', q: 'nightly' });
    expect((out[1] as Extract<AskEvent, { t: 'sources' }>).meaning).toBe(false);
  });
});

describe('runLocal: Research', () => {
  it('reads notes only and names the web and tools as needing the server, only when they are on', async () => {
    const both = await events({ mode: 'research', web: true, tools: true });
    expect(both.map((e) => e.t)).toEqual([
      'searched',
      'sources',
      'awayweb',
      'awaytools',
      'writing',
      'token',
      'token',
      'done',
    ]);
    expect(chatBodies[0]!.messages[0]!.content).toContain('research assistant');
    const plain = await events({ mode: 'research' });
    expect(plain.some((e) => e.t === 'awayweb' || e.t === 'awaytools')).toBe(false);
    const web = await events({ mode: 'research', web: true });
    expect(web.map((e) => e.t)).toContain('awayweb');
    expect(web.map((e) => e.t)).not.toContain('awaytools');
  });

  it('sends Ollama no web or tool part, even with both on in the chat', async () => {
    await events({ mode: 'research', web: true, tools: true });
    const sent = chatBodies[0]! as Record<string, unknown>;
    expect(Object.keys(sent)).toEqual(expect.not.arrayContaining(['tools', 'web']));
    expect(JSON.stringify(sent)).not.toMatch(/"tools"|"web"/);
  });
});

describe('localPieces: the server word rule', () => {
  const ids = async (q: string) => (await localPieces(q, { limit: 10 })).map((p) => p.id);
  beforeEach(() => {
    embed = () => new Response('{}', { status: 500 });
    rows.notes = [
      row('anime', { title: 'anime', body: 'Frieren, Dungeon Meshi' }),
      row('watching', { title: 'Evening', body: 'watching films' }),
      row('both', { title: 'anime', body: 'watching later' }),
    ];
  });

  it('finds the anime note for a whole question, any word matching', async () => {
    expect(await ids('QA what anime do I want to watch?')).toEqual(['both', 'anime', 'watching']);
  });

  it('finds nothing for a question of stop words and short words', async () => {
    expect(await ids('what do I and the')).toEqual([]);
  });

  it('matches a word as a prefix', async () => {
    expect(await ids('watch')).toEqual(['both', 'watching']);
  });
});
