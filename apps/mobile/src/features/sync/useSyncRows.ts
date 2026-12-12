import { useEffect, useMemo, useState } from 'react';
import {
  firstPullFailed,
  firstPullSettled,
  whenFirstPullSettled,
  type SyncEngine,
  type SyncTable,
  type ViewRow,
} from '@cache/core';
import { sameIds } from '../../lib/sameIds';
import { toast } from '../../ui/Toast';
import { onForget } from './forgetHooks';
import { useHiddenRows } from './hiddenRows';
import { getSyncEngine } from './syncInstance';

interface Rows {
  rows: ViewRow[];
  loaded: boolean;
  /** Rows with two versions waiting for a choice. */
  conflicted: ReadonlySet<string>;
  /** Rows whose last edit the server refused for good. */
  refused: ReadonlySet<string>;
}
const NO_IDS: ReadonlySet<string> = new Set();
const NONE: Rows = { rows: [], loaded: false, conflicted: NO_IDS, refused: NO_IDS };

let told = false;
onForget(() => {
  told = false;
});

/** Which rows of the table the engine holds back for a choice or a refusal. */
async function flagged(engine: SyncEngine, table: SyncTable) {
  const { conflicts, refused } = engine.status();
  const [open, refusedRows] = await Promise.all([
    conflicts > 0 ? engine.conflicts() : [],
    refused > 0 ? engine.refusedRows() : [],
  ]).catch(() => [[], []] as const);
  const ids = (list: readonly { table: SyncTable; id: string }[]) =>
    new Set(list.filter((r) => r.table === table).map((r) => r.id));
  return { conflicted: ids(open), refused: ids(refusedRows) };
}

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
      const flags = await flagged(engine, table);
      if (!live || mine !== ticket) return;
      if (rows.length === 0 && !firstPullSettled()) {
        setState({ rows, loaded: false, ...flags });
        void whenFirstPullSettled().then(read);
        return;
      }
      // the workspaces table is empty on a server that has none yet: only the notes warrant the toast
      if (table === 'notes' && rows.length === 0 && firstPullFailed() && !told) {
        told = true;
        toast('Could not load notes');
      }
      setState((before) => ({
        rows,
        loaded: true,
        conflicted: sameIds(before.conflicted, flags.conflicted)
          ? before.conflicted
          : flags.conflicted,
        refused: sameIds(before.refused, flags.refused) ? before.refused : flags.refused,
      }));
    };

    void getSyncEngine().then(
      (engine) => {
        if (!live) return;
        stop = engine.subscribe(() => void read());
        void read();
      },
      () => undefined,
    );
    // the copy is gone: what this list held goes with it, and the ticket drops reads still on the way
    const stopForget = onForget(() => {
      ticket += 1;
      setState(NONE);
    });
    return () => {
      live = false;
      stop?.();
      stopForget();
    };
  }, [table]);

  const rows = useMemo(
    () => (hidden.size ? state.rows.filter((r) => !hidden.has(r.id)) : state.rows),
    [state.rows, hidden],
  );
  return { rows, loaded: state.loaded, conflicted: state.conflicted, refused: state.refused };
}
