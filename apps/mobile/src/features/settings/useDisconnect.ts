import { useCallback, useState } from 'react';
import { readUnsyncedEdits, type UnsyncedEdits } from '@cache/core';
import { readForDisconnect, requestDisconnect } from '../../lib/disconnectRequest';
import { disconnectThisDevice } from '../device/deviceSession';
import { toastSaveFailure } from '../notes/saveToast';
import { copyRows } from '../sync/copyText';
import { isCopyUnreadable } from '../sync/openStore';
import { getSyncEngine, isForgotten } from '../sync/syncInstance';

/**
 * Disconnect goes straight through when everything is on the server; with edits that are not, it
 * first shows what would be lost and lets the words be copied. When the copy cannot be read it
 * says so and does nothing (the next tap reads again): the edits it may hold are not worth
 * guessing about.
 */
export function useDisconnect() {
  const [pending, setPending] = useState<UnsyncedEdits | null>(null);

  const request = useCallback(
    () =>
      void requestDisconnect({
        read: () =>
          readForDisconnect(() => readUnsyncedEdits(getSyncEngine, isForgotten), isCopyUnreadable),
        disconnect: () => void disconnectThisDevice(),
        confirm: setPending,
        unreadable: () => toastSaveFailure('local'),
      }),
    [],
  );

  const copy = useCallback(async () => {
    try {
      const engine = await getSyncEngine();
      await copyRows(engine, await engine.unsyncedRows());
    } catch {
      // nothing to copy from an unreadable copy
    }
  }, []);

  const cancel = useCallback(() => setPending(null), []);
  const confirm = useCallback(() => {
    setPending(null);
    void disconnectThisDevice();
  }, []);

  return { pending, request, copy, cancel, confirm };
}
