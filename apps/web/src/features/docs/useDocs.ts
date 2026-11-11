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

/** The docs of one view; realtime events refetch it, debounced so a burst is one request. */
export function useDocs(view: DocsView, enabled = true): DocsData {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [loaded, setLoaded] = useState(false);
  const latest = useRef(0);
  const shownView = useRef(view);

  const reload = useCallback(async () => {
    if (!enabled) return;
    const ticket = ++latest.current;
    try {
      const next = await listDocs({ view });
      if (ticket === latest.current) {
        setDocs(next);
        setLoaded(true);
      }
    } catch {
      if (ticket === latest.current) toast('Could not load docs');
    }
  }, [view, enabled]);

  useEffect(() => {
    if (!enabled) return;
    if (shownView.current !== view) {
      shownView.current = view;
      setDocs([]);
    }
    setLoaded(false);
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
    setDocs((all) => all.filter((d) => d.id !== id));
  }, []);

  return { docs, loaded, reload, removeLocal };
}
