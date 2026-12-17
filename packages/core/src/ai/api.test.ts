import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../request';

type Invoked = { data: unknown; error: unknown };
const invoked: { name: string; body: unknown }[] = [];
let next: Invoked | Error = { data: null, error: null };

vi.mock('../auth', () => ({
  getClient: () => ({
    functions: {
      invoke(name: string, options: { body: unknown }) {
        invoked.push({ name, body: options.body });
        return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
      },
    },
  }),
}));

const { aiCatchup, aiEmbed, aiSaveSettings, aiSearch, aiStatus, aiWarm } = await import('./api');

const ok = (data: unknown) => {
  next = { data, error: null };
};
const httpError = (status: number, body: unknown = {}) => {
  next = {
    data: null,
    error: { message: 'non-2xx', context: { status, json: () => Promise.resolve(body) } },
  };
};

beforeEach(() => {
  invoked.length = 0;
  ok(null);
});

describe('ai api', () => {
  it('asks the ai function for the status', async () => {
    const status = { reachable: true };
    ok(status);
    expect(await aiStatus()).toBe(status);
    expect(invoked).toEqual([{ name: 'ai', body: { op: 'status' } }]);
  });

  it('embeds one row and catches up with an optional limit', async () => {
    ok({ chunks: 2, skipped: false });
    await aiEmbed('doc', 'd1');
    ok({ embedded: 8, remaining: 3 });
    expect(await aiCatchup()).toEqual({ embedded: 8, remaining: 3 });
    await aiCatchup(16);
    expect(invoked.map((i) => i.body)).toEqual([
      { op: 'embed', kind: 'doc', id: 'd1' },
      { op: 'catchup' },
      { op: 'catchup', limit: 16 },
    ]);
  });

  it('sends the typed text and the word query, and maps rows', async () => {
    ok({
      meaning: true,
      results: [
        {
          kind: 'note',
          id: 'n1',
          title: 'T',
          snippet: 's',
          updated_at: '2026-11-01T00:00:00Z',
          pinned: true,
          tags: null,
          rank: 0.5,
        },
      ],
    });
    const answer = await aiSearch('red car', { limit: 8 });
    expect(invoked[0]?.body).toEqual({
      op: 'search',
      q: 'red car',
      tsq: '(red) & (car:*)',
      lim: 8,
    });
    expect(answer.meaning).toBe(true);
    expect(answer.results[0]).toMatchObject({
      id: 'n1',
      updatedAt: '2026-11-01T00:00:00Z',
      tags: [],
    });
  });

  it('sends the workspace of a scoped search, and nothing for all of them', async () => {
    ok({ meaning: false, results: [] });
    await aiSearch('red', { workspace: 'w1' });
    await aiSearch('red', { workspace: null });
    expect(invoked[0]?.body).toMatchObject({ workspace: 'w1' });
    expect(invoked[1]?.body).not.toHaveProperty('workspace');
  });

  it('sends the folder of a scoped search beside its workspace', async () => {
    ok({ meaning: false, results: [] });
    await aiSearch('red', { workspace: 'w1', folder: 'f1' });
    await aiSearch('red', { workspace: 'w1', folder: null });
    expect(invoked[0]?.body).toMatchObject({ workspace: 'w1', folder: 'f1' });
    expect(invoked[1]?.body).not.toHaveProperty('folder');
  });

  it('sends an empty tsq when the text has no words', async () => {
    ok({ meaning: false, results: [] });
    await aiSearch('?!');
    expect(invoked[0]?.body).toMatchObject({ tsq: '' });
  });

  it('sends only the wanted words as q, and nothing when a word is excluded', async () => {
    ok({ meaning: false, results: [] });
    await aiSearch('Trip or "new york"');
    await aiSearch('trip -paris');
    expect(invoked.map((i) => (i.body as { q: string }).q)).toEqual(['trip new york', '']);
    expect(invoked[1]?.body).toMatchObject({ tsq: '(trip) & !(paris)' });
  });

  it('cuts q to 500 characters but leaves the tsq whole', async () => {
    ok({ meaning: false, results: [] });
    await aiSearch(Array.from({ length: 200 }, (_, i) => `w${i}x`).join(' '));
    const body = invoked[0]?.body as { q: string; tsq: string };
    expect(body.q.length).toBe(500);
    expect(body.tsq.length).toBeGreaterThan(500);
  });

  it('warms the search model', async () => {
    ok({});
    await aiWarm();
    expect(invoked[0]).toEqual({ name: 'ai', body: { op: 'warm' } });
  });

  it('saves settings and returns the stored ones', async () => {
    ok({ settings: { chatModel: 'a', contextK: 8, searchModel: 'e' } });
    expect(await aiSaveSettings({ contextK: 8 })).toEqual({
      chatModel: 'a',
      contextK: 8,
      searchModel: 'e',
    });
    expect(invoked[0]?.body).toEqual({ op: 'settings', contextK: 8 });
  });

  it('maps a 503 to ollama_unreachable', async () => {
    httpError(503, { error: 'ollama_unreachable' });
    const e = await aiCatchup().catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ApiError);
    expect(e).toMatchObject({ status: 503, code: 'ollama_unreachable' });
  });

  it('keeps the status and the server code of other failures', async () => {
    httpError(400, { error: 'bad_request' });
    expect(await aiSaveSettings({}).catch((x: unknown) => x)).toMatchObject({
      status: 400,
      code: 'bad_request',
    });
    next = {
      data: null,
      error: {
        message: 'x',
        context: { status: 404, json: () => Promise.reject(new Error('no body')) },
      },
    };
    expect(await aiStatus().catch((x: unknown) => x)).toMatchObject({ status: 404, code: '' });
  });

  it('maps a request that never arrived to status 0', async () => {
    next = { data: null, error: { message: 'Failed to send', context: new TypeError('fetch') } };
    expect(await aiStatus().catch((x: unknown) => x)).toMatchObject({ status: 0 });
  });
});
