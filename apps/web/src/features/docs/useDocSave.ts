import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isEmptyDoc } from '@cache/core';
import { createPendingSaver, type PendingSaver } from '../notes/pendingSaver';
import { toastSaveFailure } from '../notes/saveToast';
import { registerOpenDoc } from './docBus';
import { createRow, readRow, updateRow } from '../sync/writes';
import { docSavers } from './docSavers';
import { useRetryTriggers } from './useRetryTriggers';

const SAVE_DELAY = 600;

/**
 * Autosave like the note sheet: a pause after typing saves, closing saves now. A new doc is
 * only created once it has something in it, and saves never overlap. Leaving the page saves too.
 * A saved doc has one saver for the whole page (see saverRegistry), and `start` is the text the
 * editor must begin with: unsaved text from an earlier visit wins over the server copy.
 */
export function useDocSave(
  initialId: string | null,
  serverBody: string,
  initialEdited: string,
  onCreated?: (id: string) => void,
) {
  const id = useRef(initialId);
  const created = useRef(onCreated);
  created.current = onCreated;
  const live = useRef(true);
  const [editedAt, setEditedAt] = useState(initialEdited);

  const write = async (body: string) => {
    if (id.current) {
      await updateRow('docs', id.current, { body });
      const row = await readRow('docs', id.current);
      if (row) setEditedAt(row.updated_at);
    } else if (!isEmptyDoc(body)) {
      const row = await createRow('docs', { body });
      id.current = row.id;
      // a retry that outlives the editor must not move the address
      if (live.current) created.current?.(row.id);
      setEditedAt(row.updated_at);
    }
  };

  const latestWrite = useRef(write);
  latestWrite.current = write;
  const fresh = useMemo(
    () =>
      initialId
        ? null
        : createPendingSaver((body) => latestWrite.current(body), SAVE_DELAY, {
            onError: toastSaveFailure,
          }),
    [initialId],
  );
  const entry = initialId ? docSavers.acquire(initialId, write) : null;
  const saver: PendingSaver = (entry?.saver ?? fresh)!;
  const [start] = useState(() => saver.peek() ?? serverBody);

  const flush = useCallback((): Promise<void> => saver.flush(), [saver]);
  const change = useCallback((body: string) => saver.set(body), [saver]);

  useRetryTriggers(saver.retryNow);

  useEffect(() => {
    live.current = true;
    const hidden = () => {
      if (document.visibilityState === 'hidden') saver.leave();
    };
    const leave = () => saver.leave();
    window.addEventListener('pagehide', leave);
    document.addEventListener('visibilitychange', hidden);
    const unregister = registerOpenDoc({ id: () => id.current, flush });
    const release = entry ? docSavers.mount(entry) : undefined;
    return () => {
      live.current = false;
      window.removeEventListener('pagehide', leave);
      document.removeEventListener('visibilitychange', hidden);
      unregister();
      void flush();
      release?.();
    };
  }, [saver, entry, flush]);

  return { start, change, flush, editedAt, hasPending: () => saver.peek() !== null };
}
