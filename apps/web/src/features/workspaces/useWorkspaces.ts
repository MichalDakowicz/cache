import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { liveWorkspaces, parseWorkspace, type ServerRow, type Workspace } from '@cache/core';
import { getSyncEngine, isLocalCopyGone, subscribeLocalCopy } from '../sync/syncInstance';

const NONE: ServerRow[] = [];

/**
 * The workspaces on this device: `all` with the deleted ones (a deleted one still places items
 * that are waiting to move), `live` without them, Main first. Reads the local copy, so it follows
 * every write and pull and works offline.
 */
export function useWorkspaces(): { all: Workspace[]; live: Workspace[] } {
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
      const next = await engine.rows('workspaces').catch(() => NONE);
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

  return useMemo(() => ({ all: rows.map(parseWorkspace), live: liveWorkspaces(rows) }), [rows]);
}
