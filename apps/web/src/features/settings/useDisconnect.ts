import { useCallback, useState } from 'react';
import { CLOSE_MS, calm } from '../conflict/motion';
import { usePresence } from '../conflict/usePresence';
import { disconnectThisDevice } from '../lock/deviceStore';
import { copyTexts, currentTexts } from '../sync/copyText';
import { getSyncEngine, isLocalCopyGone } from '../sync/syncInstance';
import { readUnsyncedEdits, type UnsyncedEdits } from '../sync/unsynced';

/**
 * Disconnect goes straight through when everything is on the server; with edits that are not, it
 * first shows what would be lost, and lets the words be copied. When the copy cannot be read it
 * does nothing (a click reads it again): the edits it may hold are not worth guessing about.
 */
export function useDisconnect() {
  const [pending, setPending] = useState<UnsyncedEdits | null>(null);
  const { shown, closing } = usePresence(pending, calm() ? 0 : CLOSE_MS);

  const request = useCallback(async () => {
    const found = await readUnsyncedEdits(getSyncEngine, isLocalCopyGone);
    if (found === 'unknown') return;
    if (found === 'none') void disconnectThisDevice();
    else setPending(found);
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
