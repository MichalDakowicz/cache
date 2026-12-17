import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isEmptyDoc } from '@cache/core';
import { createPendingSaver, type PendingSaver } from '../notes/pendingSaver';
import { toastSaveFailure } from '../notes/saveToast';
import { pageInput } from '../../lib/inputHeld';
import { holdOpenWork } from '../../lib/openWork';
import { registerOpenDoc } from './docBus';
import { createRow, readRow, removeRow, updateRow, type Base } from '../sync/writes';
import { newItemPlace } from '../workspaces/newItemPlace';
import { docSavers } from './docSavers';
import { useRetryTriggers } from './useRetryTriggers';

const SAVE_DELAY = 600;

/**
 * Autosave like the note sheet: a pause after typing saves, closing saves now. A new doc is
 * only created once it has something in it, and saves never overlap. Leaving the page saves too.
 * A saved doc has one saver for the whole page (see saverRegistry), and `start` is the text the
 * editor must begin with: unsaved text from an earlier visit wins over the server copy. `base` is
 * the version of the doc this editor opened on; its saves are judged against it while it is open.
 */
export function useDocSave(
  initialId: string | null,
  serverBody: string,
  initialEdited: string,
  base: Base | null,
  onCreated?: (id: string) => void,
) {
  const id = useRef(initialId);
  const created = useRef(onCreated);
  created.current = onCreated;
  const live = useRef(true);
  const [editedAt, setEditedAt] = useState(initialEdited);

  const [opened] = useState(base);
  // a new doc lands where the editor was opened, wherever the owner goes before the first save
  const [place] = useState(() => (initialId ? {} : newItemPlace()));

  const unadopt = useRef<(() => void) | undefined>(undefined);
  const creating = useRef<Promise<void> | null>(null);
  /** One create at most, whoever asks first: the autosave or an image needing a parent. */
  const create = (body: string): Promise<void> =>
    (creating.current ??= (async () => {
      const row = await createRow('docs', { body, ...place });
      id.current = row.id;
      // a late write to this doc must find the editor's saver, not read around it
      if (fresh && live.current) unadopt.current = docSavers.adopt(row.id, fresh);
      // a retry that outlives the editor must not move the address
      if (live.current) created.current?.(row.id);
      setEditedAt(row.updated_at);
    })().catch((e: unknown) => {
      creating.current = null;
      throw e;
    }));

  const write = async (body: string, on: Base | null) => {
    if (!id.current) await creating.current;
    if (id.current) {
      await updateRow('docs', id.current, { body }, on);
      const row = await readRow('docs', id.current);
      if (row) setEditedAt(row.updated_at);
    } else if (!isEmptyDoc(body)) await create(body);
  };

  const latestWrite = useRef(write);
  latestWrite.current = write;
  const fresh = useMemo(
    () =>
      initialId
        ? null
        : createPendingSaver((body) => latestWrite.current(body, null), SAVE_DELAY, {
            onError: toastSaveFailure,
          }),
    [initialId],
  );
  const entry = initialId ? docSavers.acquire(initialId, write, opened) : null;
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
    // a doc not saved yet has no address, so the page cannot tell it is open
    const unheld = entry ? undefined : holdOpenWork();
    return () => {
      live.current = false;
      unheld?.();
      window.removeEventListener('pagehide', leave);
      document.removeEventListener('visibilitychange', hidden);
      unregister();
      void flush().finally(() => {
        unadopt.current?.();
        unadopt.current = undefined;
      });
      release?.();
    };
  }, [saver, entry, flush]);

  /** A resolved conflict: from here this editor's saves are judged against the server's version. */
  const rebase = (next: Base) => {
    if (entry) entry.base = next;
  };

  /** The doc's id, creating a new doc now with `body`: an image needs its parent first. */
  const parent = async (body: string): Promise<string> => {
    if (!id.current) await create(body);
    return id.current!;
  };

  /** A doc made here that turned out to hold nothing: gone, and the editor is a new doc again. */
  const discard = async () => {
    const gone = id.current;
    if (!gone || initialId) return;
    id.current = null;
    creating.current = null;
    unadopt.current?.();
    unadopt.current = undefined;
    fresh?.discard();
    await removeRow('docs', gone);
  };

  return {
    parent,
    discard,
    /** Null until the new doc is first saved. */
    id: () => id.current,
    start,
    change,
    flush,
    rebase,
    editedAt,
    setEditedAt,
    hasPending: () => saver.peek() !== null,
    /** Nothing typed here is waiting to be saved or being saved, and no composition or drag is going on. */
    idle: () => !saver.busy() && saver.peek() === null && !pageInput().held(),
    /** The version of the doc this editor's saves are judged against. */
    held: () => entry?.base ?? null,
  };
}
