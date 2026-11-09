import { useCallback, useEffect, useRef, useState } from 'react';
import { listDocs, purgeTrashedDocsOlderThan30Days, subscribeDocs } from '@cache/core';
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
export function useDocs(view: DocsView): DocsData {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [loaded, setLoaded] = useState(false);
  const latest = useRef(0);

  const reload = useCallback(async () => {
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
  }, [view]);

  useEffect(() => {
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
  }, [reload]);

  useEffect(() => {
    void purgeTrashedDocsOlderThan30Days().catch(() => undefined);
  }, []);

  const removeLocal = useCallback((id: string) => {
    setDocs((all) => all.filter((d) => d.id !== id));
  }, []);

  return { docs, loaded, reload, removeLocal };
}
