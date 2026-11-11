import { useCallback, useState } from 'react';
import { CLOSE_MS, calm } from '../conflict/motion';
import { usePresence } from '../conflict/usePresence';
import { disconnectThisDevice } from '../lock/deviceStore';
import { copyTexts, currentTexts } from '../sync/copyText';
import { getSyncEngine } from '../sync/syncInstance';
import { readUnsynced, type UnsyncedItem } from '../sync/unsynced';

interface Pending {
  edits: number;
  items: UnsyncedItem[];
}

/**
 * Disconnect goes straight through when everything is on the server; with edits that are not, it
 * first shows what would be lost, and lets the words be copied.
 */
export function useDisconnect() {
  const [pending, setPending] = useState<Pending | null>(null);
  const { shown, closing } = usePresence(pending, calm() ? 0 : CLOSE_MS);

  const request = useCallback(async () => {
    let found: Pending | null = null;
    try {
      const engine = await getSyncEngine();
      const edits = await engine.unsynced();
      if (edits > 0) found = { edits, items: await readUnsynced(engine).catch(() => []) };
    } catch {
      // a copy that cannot be read holds nothing that could be lost
    }
    if (found) setPending(found);
    else void disconnectThisDevice();
  }, []);

  const copy = useCallback(async () => {
    try {
      const engine = await getSyncEngine();
      await copyTexts(await currentTexts(engine, await engine.unsyncedRows()));
    } catch {
      // nothing to copy from an unreadable copy
    }
  }, []);

  const cancel = useCallback(() => setPending(null), []);
  const confirm = useCallback(() => {
    setPending(null);
    void disconnectThisDevice();
  }, []);

  return { shown, closing, request, copy, cancel, confirm };
}
