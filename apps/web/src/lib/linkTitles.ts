import { useEffect, useSyncExternalStore } from 'react';
import { getClient } from '@cache/core';
import { createLinkTitleStore } from './linkTitleStore';

const store = createLinkTitleStore({
  async read(urls) {
    const { data, error } = await getClient()
      .from('link_titles')
      .select('url, title')
      .in('url', urls);
    if (error || !data) return null;
    return new Map((data as { url: string; title: string | null }[]).map((r) => [r.url, r.title]));
  },
  async fetch(url) {
    const { data, error } = await getClient().functions.invoke('link-title', { body: { url } });
    if (error) return null;
    const title = (data as { title?: unknown } | null)?.title;
    return typeof title === 'string' ? title : null;
  },
});

/**
 * The fetched title of a page, or null until (or unless) there is one. Without `ask` nothing is requested. With `wait` the page is only
 * asked for once the address has stopped changing, so an address being typed is not fetched in pieces.
 */
export function useLinkTitle(url: string, ask: boolean, wait = 0): string | null {
  useEffect(() => {
    if (!ask) return;
    if (!wait) return store.request([url]);
    const timer = setTimeout(() => store.request([url]), wait);
    return () => clearTimeout(timer);
  }, [url, ask, wait]);
  return useSyncExternalStore(store.subscribe, () => store.get(url));
}
