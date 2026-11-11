import { useCallback, useEffect, useRef, useState } from 'react';
import { listDocs, purgeTrash, subscribeDocs } from '@cache/core';
import type { Doc, DocsView } from '@cache/core';
import { toast } from '../../lib/toast';

const REFETCH_DELAY = 250;

export interface DocsData {
  docs: Doc[];
  loaded: boolean;
  reload: () => Promise<void>;
  removeLocal: (id: string) => void;
}

interface Loaded {
  view: DocsView | null;
  docs: Doc[];
  done: boolean;
}
const NONE: Loaded = { view: null, docs: [], done: false };

/**
 * The docs of one view; realtime events refetch it, debounced so a burst is one request. A list
 * that is not `enabled` is empty and not loaded: nothing of an earlier opening shows.
 */
export function useDocs(view: DocsView, enabled = true): DocsData {
  const [state, setState] = useState<Loaded>(NONE);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    if (!enabled) return;
    const ticket = ++latest.current;
    try {
      const next = await listDocs({ view });
      if (ticket === latest.current) setState({ view, docs: next, done: true });
    } catch {
      if (ticket === latest.current) toast('Could not load docs');
    }
  }, [view, enabled]);

  useEffect(() => {
    if (!enabled) {
      latest.current++;
      setState(NONE);
      return;
    }
    setState((s) => (s.view === view && s.done ? { ...s, done: false } : { ...NONE, view }));
    void reload();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = subscribeDocs(() => {
      clearTimeout(timer);
      timer = setTimeout(() => void reload(), REFETCH_DELAY);
    });
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [reload, view, enabled]);

  useEffect(() => {
    if (view === 'docs') void purgeTrash().catch(() => undefined);
  }, [view]);

  const removeLocal = useCallback((id: string) => {
    setState((s) => ({ ...s, docs: s.docs.filter((d) => d.id !== id) }));
  }, []);

  const current = enabled && state.view === view;
  return { docs: current ? state.docs : [], loaded: current && state.done, reload, removeLocal };
}
