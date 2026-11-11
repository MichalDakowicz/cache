import { describe, expect, it, vi } from 'vitest';
import { createLinkTitleStore, type TitleBackend } from './linkTitleStore';

const settle = () => new Promise((r) => setTimeout(r, 0));

function make(rows: Record<string, string | null>, fetched: Record<string, string | null> = {}) {
  const backend = {
    read: vi.fn(async (urls: string[]) => {
      const m = new Map<string, string | null>();
      for (const u of urls) if (u in rows) m.set(u, rows[u] ?? null);
      return m;
    }),
    fetch: vi.fn(async (url: string) => fetched[url] ?? null),
  } satisfies TitleBackend;
  return { backend, store: createLinkTitleStore(backend) };
}

describe('link title store', () => {
  it('reads known titles in one batch and fetches only the missing ones', async () => {
    const { backend, store } = make({ 'https://a.dev': 'A' }, { 'https://b.dev': 'B' });
    store.request(['https://a.dev']);
    store.request(['https://b.dev']);
    await settle();
    expect(backend.read).toHaveBeenCalledTimes(1);
    expect(backend.read).toHaveBeenCalledWith(['https://a.dev', 'https://b.dev']);
    expect(backend.fetch).toHaveBeenCalledTimes(1);
    expect(backend.fetch).toHaveBeenCalledWith('https://b.dev');
    expect(store.get('https://a.dev')).toBe('A');
    expect(store.get('https://b.dev')).toBe('B');
  });

  it('asks once per address for the whole session', async () => {
    const { backend, store } = make({}, { 'https://a.dev': 'A' });
    store.request(['https://a.dev']);
    await settle();
    store.request(['https://a.dev']);
    await settle();
    expect(backend.read).toHaveBeenCalledTimes(1);
    expect(backend.fetch).toHaveBeenCalledTimes(1);
  });

  it('does not fetch when the table could not be read, and stays silent on failures', async () => {
    const { backend, store } = make({});
    backend.read.mockRejectedValueOnce(new Error('offline'));
    store.request(['https://a.dev']);
    await settle();
    expect(backend.fetch).not.toHaveBeenCalled();
    expect(store.get('https://a.dev')).toBeNull();
    backend.fetch.mockRejectedValueOnce(new Error('boom'));
    store.request(['https://b.dev']);
    await settle();
    expect(store.get('https://b.dev')).toBeNull();
  });

  it('trims and cleans titles, and tells listeners', async () => {
    const { store } = make({ 'https://a.dev': `  ${'x'.repeat(300)} ` });
    const seen = vi.fn();
    store.subscribe(seen);
    store.request(['https://a.dev']);
    await settle();
    expect(store.get('https://a.dev')?.length).toBe(120);
    expect(seen).toHaveBeenCalled();
  });
});

describe('link title store batches and failures', () => {
  const urls = (n: number) => Array.from({ length: n }, (_, i) => `https://a.dev/${i}`);

  it('reads at most 50 addresses at a time', async () => {
    const { backend, store } = make(Object.fromEntries(urls(120).map((u) => [u, 't'])));
    store.request(urls(120));
    for (let i = 0; i < 5; i++) await settle();
    const sizes = backend.read.mock.calls.map(([batch]) => batch.length);
    expect(sizes).toEqual([50, 50, 20]);
    expect(store.get('https://a.dev/119')).toBe('t');
  });

  it('does not mark a failed batch as asked, so a later request tries again', async () => {
    let fail = true;
    const backend = {
      read: vi.fn(async (list: string[]) =>
        fail ? null : new Map(list.map((u) => [u, 'T'] as const)),
      ),
      fetch: vi.fn(async () => null),
    } satisfies TitleBackend;
    const store = createLinkTitleStore(backend);
    store.request(['https://a.dev/x']);
    await settle();
    expect(backend.fetch).not.toHaveBeenCalled();
    fail = false;
    store.request(['https://a.dev/x']);
    await settle();
    expect(backend.read).toHaveBeenCalledTimes(2);
    expect(store.get('https://a.dev/x')).toBe('T');
  });
});
