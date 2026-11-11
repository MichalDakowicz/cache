import { useEffect, useState } from 'react';
import type { Doc } from '@cache/core';
import { firstPullFailed, pageFirstPull } from '../sync/firstPull';
import { findRow } from '../sync/openRow';
import { docFromRow } from '../sync/rows';
import { getSyncEngine } from '../sync/syncInstance';

export type DocLoad =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'failed' }
  | { status: 'ready'; doc: Doc | null };

/**
 * Reads the doc from this device's copy once; the editor owns the text from then on. A null id is
 * a new, unsaved doc. A doc that is not in the copy waits for the first pull, then is asked for
 * from the server. "missing" is a doc the server confirmed absent; with no connection, a pull
 * that failed or a lookup that did not get through, nothing is confirmed ("failed").
 */
export function useDocLoad(id: string | null): DocLoad {
  const [load, setLoad] = useState<DocLoad>(
    id ? { status: 'loading' } : { status: 'ready', doc: null },
  );
  useEffect(() => {
    if (!id) return setLoad({ status: 'ready', doc: null });
    let live = true;
    setLoad({ status: 'loading' });
    void (async () => {
      const engine = await getSyncEngine();
      const row = await findRow(engine, pageFirstPull, 'docs', id);
      if (!live) return;
      if (row) return setLoad({ status: 'ready', doc: docFromRow(row) });
      setLoad({ status: engine.status().offline || firstPullFailed() ? 'failed' : 'missing' });
    })().catch(() => live && setLoad({ status: 'failed' }));
    return () => {
      live = false;
    };
  }, [id]);
  return load;
}
