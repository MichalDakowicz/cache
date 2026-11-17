import { useEffect, useMemo, useState } from 'react';
import {
  firstPullFailed,
  firstPullSettled,
  whenFirstPullSettled,
  type SyncTable,
  type ViewRow,
} from '@cache/core';
import { toast } from '../../ui/Toast';
import { useHiddenRows } from './hiddenRows';
import { getSyncEngine } from './syncInstance';

interface Rows {
  rows: ViewRow[];
  loaded: boolean;
}
const NONE: Rows = { rows: [], loaded: false };

let told = false;

/**
 * Every row of a table on this phone (trashed and archived included), with the queued local writes
 * applied. A phone with no copy yet waits for its first pull so it does not flash "empty".
 */
export function useSyncRows(table: SyncTable): Rows {
  const [state, setState] = useState<Rows>(NONE);
  const hidden = useHiddenRows();

  useEffect(() => {
    let live = true;
    let ticket = 0;
    let stop: (() => void) | undefined;

    const read = async () => {
      const mine = ++ticket;
      const engine = await getSyncEngine().catch(() => null);
      if (!engine) return;
      const rows = await engine.rows(table).catch(() => []);
      if (!live || mine !== ticket) return;
      if (rows.length === 0 && !firstPullSettled()) {
        setState({ rows, loaded: false });
        void whenFirstPullSettled().then(read);
        return;
      }
      if (rows.length === 0 && firstPullFailed() && !told) {
        told = true;
        toast('Could not load notes');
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
  }, [table]);

  const rows = useMemo(
    () => (hidden.size ? state.rows.filter((r) => !hidden.has(r.id)) : state.rows),
    [state.rows, hidden],
  );
  return { rows, loaded: state.loaded };
}
