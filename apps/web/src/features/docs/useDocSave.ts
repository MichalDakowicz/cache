import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createDoc, isEmptyDoc, updateDoc } from '@cache/core';
import { toast } from '../../lib/toast';
import { registerOpenDoc } from './docBus';
import { useRetryTriggers } from './useRetryTriggers';
import { createSaveQueue } from './saveQueue';

const SAVE_DELAY = 600;

/**
 * Autosave like the note sheet: a pause after typing saves, closing saves now. A new doc is
 * only created once it has something in it, and saves never overlap. Leaving the page saves too.
 */
export function useDocSave(
  initialId: string | null,
  initialEdited: string,
  onCreated?: (id: string) => void,
) {
  const id = useRef(initialId);
  const created = useRef(onCreated);
  created.current = onCreated;
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const [editedAt, setEditedAt] = useState(initialEdited);

  const queue = useMemo(
    () =>
      createSaveQueue(
        async (body) => {
          if (id.current) setEditedAt((await updateDoc(id.current, { body })).updatedAt);
          else if (!isEmptyDoc(body)) {
            const doc = await createDoc({ body });
            id.current = doc.id;
            created.current?.(doc.id);
            setEditedAt(doc.updatedAt);
          }
        },
        () => toast('Could not reach the server'),
      ),
    [],
  );

  const flush = useCallback((): Promise<void> => {
    clearTimeout(timer.current);
    return queue.flush();
  }, [queue]);

  const change = useCallback(
    (body: string) => {
      queue.set(body);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), SAVE_DELAY);
    },
    [queue, flush],
  );

  useRetryTriggers(queue.retryNow);

  useEffect(() => {
    const hidden = () => {
      if (document.visibilityState === 'hidden') void flush();
    };
    const leave = () => void flush();
    window.addEventListener('pagehide', leave);
    document.addEventListener('visibilitychange', hidden);
    const unregister = registerOpenDoc({ id: () => id.current, flush });
    return () => {
      window.removeEventListener('pagehide', leave);
      document.removeEventListener('visibilitychange', hidden);
      unregister();
      void flush();
    };
  }, [flush]);

  return { change, flush, editedAt, hasPending: queue.hasPending };
}
