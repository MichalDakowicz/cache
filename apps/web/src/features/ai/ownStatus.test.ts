import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let data: Record<string, string>;
const tags = {
  models: [
    { name: 'qwen3:8b', size: 1 },
    { name: 'embeddinggemma:latest', size: 2 },
  ],
};
const shows: Record<string, unknown> = {
  'qwen3:8b': { capabilities: ['completion', 'thinking'], model_info: {} },
  'embeddinggemma:latest': { capabilities: ['embedding'], model_info: {} },
  embeddinggemma: { capabilities: ['embedding'], model_info: {} },
};
let down: boolean;

beforeEach(() => {
  vi.resetModules();
  data = {};
  down = false;
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => void (data[k] = v),
    removeItem: (k: string) => void delete data[k],
  });
  vi.stubGlobal('navigator', { onLine: false });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (down) throw new TypeError('Failed to fetch');
      if (url.endsWith('/api/tags')) return Response.json(tags);
      const model = (JSON.parse(String(init?.body)) as { model: string }).model;
      return Response.json(shows[model] ?? shows[`${model}:latest`]);
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

async function load(settings: Record<string, unknown>) {
  data['cache-ai-own'] = JSON.stringify(settings);
  return import('./ownStatus');
}

describe('the Ollama on this computer', () => {
  it('is off until the owner turns it on, and then not ready', async () => {
    const own = await load({});
    expect(own.ownView().state).toBe('off');
    expect(own.ownReady()).toBe(false);
    await own.refreshOwn();
    expect(own.ownView().state).toBe('off');
  });

  it('is ready with its chat models once it answers and has the search model', async () => {
    const own = await load({ on: true, searchModel: 'embeddinggemma' });
    expect(own.ownView()).toMatchObject({ state: 'unreachable', checked: false });
    await own.refreshOwn();
    const view = own.ownView();
    expect(view).toMatchObject({
      state: 'ready',
      checked: true,
      chatModel: 'qwen3:8b',
      searchModel: 'embeddinggemma',
    });
    expect(view.chatModels.map((m) => [m.name, m.thinks])).toEqual([['qwen3:8b', true]]);
    expect(own.ownReady()).toBe(true);
    // the first model is kept as the choice so Ask finds the same one
    expect(JSON.parse(data['cache-ai-own']!)).toMatchObject({ chatModel: 'qwen3:8b' });
  });

  it('is not reachable when the network or CORS stops the call', async () => {
    const own = await load({ on: true, searchModel: 'embeddinggemma' });
    down = true;
    await own.refreshOwn();
    expect(own.ownView()).toMatchObject({ state: 'unreachable', checked: true });
    expect(own.ownReady()).toBe(false);
  });

  it('keeps the last list of chat models while it is away', async () => {
    const own = await load({ on: true, searchModel: 'embeddinggemma' });
    await own.refreshOwn();
    down = true;
    await own.refreshOwn();
    expect(own.ownView()).toMatchObject({ state: 'unreachable', chatModel: 'qwen3:8b' });
    expect(own.ownView().chatModels.map((m) => m.name)).toEqual(['qwen3:8b']);
  });

  it('needs the search model pulled when it is not installed, and shows the pull', async () => {
    const own = await load({ on: true, searchModel: 'nomic-embed-text' });
    await own.refreshOwn();
    expect(own.ownView().state).toBe('nomodel');
    own.setPullProgress(42);
    expect(own.ownView()).toMatchObject({ state: 'pulling', progress: { kind: 'pull', pct: 42 } });
    own.setPullProgress(null);
    expect(own.ownView().state).toBe('nomodel');
  });

  it('shows how far getting notes ready has come', async () => {
    const own = await load({ on: true, searchModel: 'embeddinggemma' });
    await own.refreshOwn();
    own.setSyncProgress({ done: 120, total: 412 });
    expect(own.ownView()).toMatchObject({
      state: 'syncing',
      progress: { kind: 'sync', done: 120, total: 412 },
    });
    own.setSyncProgress(null);
    expect(own.ownView().state).toBe('ready');
  });
});
