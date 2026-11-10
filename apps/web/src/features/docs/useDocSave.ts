import { useCallback, useEffect, useRef, useState } from 'react';
import { createDoc, isEmptyDoc, updateDoc } from '@cache/core';
import { toast } from '../../lib/toast';

const SAVE_DELAY = 600;

/**
 * Autosave like the note sheet: a pause after typing saves, closing saves now. A new doc is
 * only created once it has something in it, and saves never overlap.
 */
export function useDocSave(
  initialId: string | null,
  initialEdited: string,
  onCreated?: (id: string) => void,
) {
  const id = useRef(initialId);
  const created = useRef(onCreated);
  created.current = onCreated;
  const dirty = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const chain = useRef<Promise<void>>(Promise.resolve());
  const [editedAt, setEditedAt] = useState(initialEdited);

  const flush = useCallback((): Promise<void> => {
    clearTimeout(timer.current);
    const body = dirty.current;
    if (body === null) return chain.current;
    dirty.current = null;
    chain.current = chain.current.then(async () => {
      try {
        if (id.current) setEditedAt((await updateDoc(id.current, { body })).updatedAt);
        else if (!isEmptyDoc(body)) {
          const doc = await createDoc({ body });
          id.current = doc.id;
          created.current?.(doc.id);
          setEditedAt(doc.updatedAt);
        }
      } catch {
        toast('Could not reach the server');
      }
    });
    return chain.current;
  }, []);

  const change = useCallback(
    (body: string) => {
      dirty.current = body;
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), SAVE_DELAY);
    },
    [flush],
  );

  useEffect(() => () => void flush(), [flush]);

  return { change, flush, editedAt };
}
