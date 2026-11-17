import type { SyncTable } from '@cache/core';
import type { KeeperDeps } from '../../lib/draftKeeper';
import { storeIsDurable } from './openStore';
import { getSyncEngine } from './syncInstance';

/** What a draft's keeper needs to know about one row of the copy. */
export function rowDraftDeps(table: SyncTable, id: string): KeeperDeps {
  return {
    durable: () => storeIsDurable,
    pending: async () => {
      const refs = await (await getSyncEngine()).unsyncedRows();
      return refs.some((r) => r.table === table && r.id === id);
    },
    subscribe: (fn) => {
      let stop: (() => void) | undefined;
      let live = true;
      void getSyncEngine().then(
        (engine) => {
          if (live) stop = engine.subscribe(fn);
        },
        () => undefined,
      );
      return () => {
        live = false;
        stop?.();
      };
    },
  };
}
