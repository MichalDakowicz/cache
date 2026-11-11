import { useEffect, useRef, useState } from 'react';
import { localDeviceId, type SyncEngine, type SyncTable } from '@cache/core';
import { pageInput } from '../../lib/inputHeld';
import { openRowVerdict } from './openRowVerdict';
import { getSyncEngine } from './syncInstance';
import type { Base } from './writes';

/** What the watch needs from an open note sheet or doc editor. */
export interface WatchedEditor {
  /** Nothing typed here is waiting to be saved or being saved. */
  idle: () => boolean;
  /** The server version the editor's saves are judged against. */
  held: () => Base | null;
  /** The text as written now. */
  read: () => string;
  /** Puts the server's text in (caret kept) and judges later saves against its version. */
  adopt: (body: string, base: Base) => void;
}

/**
 * Keeps an open note or doc in step with the server's version: another device's edit, or the
 * merged result of this device's own save, swaps in when nothing is typed here (and no composition
 * or pressed pointer is in progress). While typing goes on the editor is left alone, and this says
 * so (true) until a swap happens, the editor shows that version, or the item closes.
 */
export function useOpenRowWatch(
  table: SyncTable,
  id: string | null,
  editor: WatchedEditor,
): boolean {
  const [elsewhere, setElsewhere] = useState(false);
  const latest = useRef(editor);
  latest.current = editor;

  useEffect(() => {
    if (!id) return;
    let live = true;
    let ticket = 0;
    let stop: (() => void) | undefined;

    const check = async (engine: SyncEngine) => {
      const mine = ++ticket;
      const row = await engine.row(table, id).catch(() => null);
      if (!live || mine !== ticket || !row) return;
      // judged now, not when the row was asked for: typing may have started since
      const e = latest.current;
      const verdict = openRowVerdict({
        snapshot: row.snapshot,
        pending: row.pending,
        idle: e.idle(),
        text: e.read(),
        held: e.held(),
        deviceId: localDeviceId(localStorage),
      });
      if (verdict === 'adopt' && row.snapshot) {
        const { updatedAt, body } = row.snapshot;
        e.adopt(body, { updatedAt, body });
        // so a later render or reopen cannot judge saves against the version before the swap
        void engine.adoptBase(table, id, { updatedAt, body }).catch(() => undefined);
      }
      if (verdict === 'hint') setElsewhere(true);
      else if (verdict === 'adopt' || verdict === 'settled') setElsewhere(false);
    };

    void getSyncEngine().then(
      (engine) => {
        if (!live) return;
        const run = () => void check(engine);
        const offInput = pageInput().onFree(run);
        const offEngine = engine.subscribe(run);
        stop = () => {
          offInput();
          offEngine();
        };
        run();
      },
      () => undefined,
    );
    return () => {
      live = false;
      stop?.();
      setElsewhere(false);
    };
  }, [table, id]);

  return elsewhere;
}
