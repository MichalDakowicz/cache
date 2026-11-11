import { useEffect, useState } from 'react';
import type { SyncConflict } from '@cache/core';
import { getSyncEngine } from '../sync/syncInstance';

/** The row as this computer shows it now (it includes typing since the clash). */
export interface ShownRow {
  title: string;
  body: string;
}

/** The conflicted row as this computer shows it, kept current while its sheet is open. */
export function useShownRow(conflict: SyncConflict | null): ShownRow | null {
  const [shown, setShown] = useState<(ShownRow & { key: string }) | null>(null);
  const key = conflict ? `${conflict.table}:${conflict.id}` : null;

  useEffect(() => {
    if (!conflict || !key) return;
    const { table, id } = conflict;
    let live = true;
    let stop: (() => void) | undefined;
    let ticket = 0;
    void getSyncEngine().then(
      (engine) => {
        if (!live) return;
        const read = () => {
          const mine = ++ticket;
          engine.row(table, id).then(
            (row) => {
              if (!live || mine !== ticket || typeof row?.body !== 'string') return;
              setShown({
                key,
                title: typeof row.title === 'string' ? row.title : '',
                body: row.body,
              });
            },
            () => undefined,
          );
        };
        stop = engine.subscribe(read);
        read();
      },
      () => undefined,
    );
    return () => {
      live = false;
      stop?.();
    };
    // one watch per conflicted item
  }, [key]);

  return shown && shown.key === key ? shown : null;
}
