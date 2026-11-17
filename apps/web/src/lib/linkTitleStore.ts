import { webLinks } from '@cache/core';

export interface TitleBackend {
  /** Rows already in link_titles for these addresses; null when the read failed. */
  read: (urls: string[]) => Promise<Map<string, string | null> | null>;
  /** Asks the server function to fetch and store one page title. */
  fetch: (url: string) => Promise<string | null>;
}

const BATCH = 50;

/**
 * Page titles per address, for the session. The table is read once per batch of up to 50 addresses and the
 * server function is only asked for addresses the table does not have, so a page is fetched once.
 * Everything fails quietly: no title just means the row keeps showing the host.
 */
export function createLinkTitleStore(backend: TitleBackend) {
  const titles = new Map<string, string | null>();
  const asked = new Set<string>();
  const listeners = new Set<() => void>();
  let queue: string[] = [];

  const notify = () => listeners.forEach((l) => l());

  /** One batch of at most BATCH addresses; false when its read failed. */
  async function runBatch(urls: string[]): Promise<boolean> {
    let rows: Map<string, string | null> | null = null;
    try {
      rows = await backend.read(urls);
    } catch {
      rows = null;
    }
    // a failed read must not turn into a second fetch of pages the table may already hold
    if (!rows) return false;
    const missing: string[] = [];
    for (const url of urls) {
      if (rows.has(url)) titles.set(url, webLinks.cleanTitle(rows.get(url)));
      else missing.push(url);
    }
    notify();
    for (const url of missing) {
      try {
        titles.set(url, webLinks.cleanTitle(await backend.fetch(url)));
      } catch {
        titles.set(url, null);
      }
      notify();
    }
    return true;
  }

  async function run(urls: string[]) {
    for (let i = 0; i < urls.length; i += BATCH) {
      const batch = urls.slice(i, i + BATCH);
      // not marked as asked: the next request for these addresses tries again
      if (!(await runBatch(batch))) batch.forEach((u) => asked.delete(u));
    }
  }

  return {
    get: (url: string): string | null => titles.get(url) ?? null,
    /** Asks for these addresses; calls in the same tick share one read. */
    request(urls: string[]) {
      const fresh = urls.filter((u) => !asked.has(u));
      if (!fresh.length) return;
      fresh.forEach((u) => asked.add(u));
      if (!queue.length) {
        queueMicrotask(() => {
          const batch = queue;
          queue = [];
          void run(batch);
        });
      }
      queue.push(...fresh);
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
