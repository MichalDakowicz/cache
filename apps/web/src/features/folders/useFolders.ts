import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { parseFolder, type Folder, type ServerRow } from '@cache/core';
import { getSyncEngine, isLocalCopyGone, subscribeLocalCopy } from '../sync/syncInstance';

const NONE: ServerRow[] = [];

/**
 * The folders on this device, deleted ones included (an item waiting to move still names its
 * folder). Reads the local copy, so it follows every write and pull and works offline.
 */
export function useFolders(): Folder[] {
  const [rows, setRows] = useState<ServerRow[]>(NONE);
  const gone = useSyncExternalStore(subscribeLocalCopy, isLocalCopyGone);

  useEffect(() => {
    if (gone) {
      setRows(NONE);
      return;
    }
    let alive = true;
    let ticket = 0;
    let stop: (() => void) | undefined;
    const read = async () => {
      const mine = ++ticket;
      const engine = await getSyncEngine().catch(() => null);
      if (!engine) return;
      const next = await engine.rows('folders').catch(() => NONE);
      if (alive && mine === ticket) setRows(next);
    };
    void getSyncEngine().then(
      (engine) => {
        if (!alive) return;
        stop = engine.subscribe(() => void read());
        void read();
      },
      () => undefined,
    );
    return () => {
      alive = false;
      stop?.();
    };
  }, [gone]);

  return useMemo(() => rows.map(parseFolder), [rows]);
}
