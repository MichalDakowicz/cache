import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { SyncTable, ViewRow } from '@cache/core';
import { toast } from '../../lib/toast';
import { firstPullFailed, firstPullSettled, whenFirstPullSettled } from './firstPull';
import { hiddenRows, subscribeHidden } from './hiddenRows';
import { getSyncEngine, isLocalCopyGone, subscribeLocalCopy } from './syncInstance';

interface Rows {
  rows: ViewRow[];
  loaded: boolean;
}
const NONE: Rows = { rows: [], loaded: false };

const FAILED_TEXT: Record<SyncTable, string> = {
  notes: 'Could not load notes',
  docs: 'Could not load docs',
};
const told = new Set<SyncTable>();

/**
 * Every row of a table on this device (trashed and archived included), with the queued local
 * writes applied. It reads the local copy, so it is `loaded` without the network; a device with
 * no copy yet waits for its first pull so it does not flash "empty". A list that is not `enabled`
 * reads nothing, and neither does one whose copy was wiped.
 */
export function useSyncRows(table: SyncTable, enabled = true): Rows {
  const [state, setState] = useState<Rows>(NONE);
  const hidden = useSyncExternalStore(subscribeHidden, hiddenRows);
  const gone = useSyncExternalStore(subscribeLocalCopy, isLocalCopyGone);

  useEffect(() => {
    // a wiped copy shows nothing, and nothing is "loaded" so no open sheet reads that as a deletion
    if (!enabled || gone) {
      setState(NONE);
      return;
    }
    let live = true;
    let ticket = 0;
    let stop: (() => void) | undefined;

    const read = async () => {
      const mine = ++ticket;
      // a stale read after a wipe finds no engine and makes no store
      const engine = await getSyncEngine().catch(() => null);
      if (!engine) return;
      const rows = await engine.rows(table).catch(() => []);
      if (!live || mine !== ticket) return;
      if (rows.length === 0 && !firstPullSettled()) {
        setState({ rows, loaded: false });
        void whenFirstPullSettled().then(read);
        return;
      }
      // no copy at all and the first pull did not get one either
      if (rows.length === 0 && firstPullFailed() && !told.has(table)) {
        told.add(table);
        toast(FAILED_TEXT[table]);
      }
      setState({ rows, loaded: true });
    };

    void getSyncEngine().then(
      (engine) => {
        if (!live) return;
        stop = engine.subscribe(() => void read());
        void read();
      },
      () => undefined,
    );
    return () => {
      live = false;
      stop?.();
    };
  }, [table, enabled, gone]);

  const rows = useMemo(
    () => (hidden.size ? state.rows.filter((r) => !hidden.has(r.id)) : state.rows),
    [state.rows, hidden],
  );
  return { rows, loaded: state.loaded };
}
