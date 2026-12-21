import { useCallback, useEffect, useRef, useState } from 'react';
import { LocalError, randomUuid } from '@cache/core';
import { shareIn } from '../../../modules/share-in';
import {
  nextShare,
  shareBody,
  shareNotePlace,
  sharedText,
  type ShareDraft,
} from '../../lib/shareText';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { isStoreDurable } from '../sync/openStore';
import { getSyncEngine } from '../sync/syncInstance';
import { createRow } from '../sync/writes';

const EMPTY: ShareDraft = { text: '', typed: false };

/**
 * The share card's text and what happens to it. It lives above the lock, in memory only: nothing
 * shared is written anywhere until Save puts it in the encrypted copy and its queue.
 */
export function useShare() {
  const [draft, setDraft] = useState(EMPTY);
  const saving = useRef(false);
  // counts shares: a save finishing after a newer one arrived must leave that card up
  const arrived = useRef(0);

  useEffect(() => {
    const read = () => {
      const payload = shareIn.take();
      if (!payload) return;
      arrived.current += 1;
      const text = sharedText(payload);
      // text already on its way into a note is not carried into the next one
      setDraft((d) => nextShare(saving.current ? EMPTY : d, text));
    };
    read();
    const sub = shareIn.addListener('onShare', read);
    return () => sub.remove();
  }, []);

  const change = useCallback((text: string) => setDraft({ text, typed: true }), []);

  /** True once the note is in the phone's queue and the card may leave. */
  const save = useCallback(async (): Promise<boolean> => {
    const body = shareBody(draft.text);
    if (body === null || saving.current) return false;
    saving.current = true;
    const mine = arrived.current;
    try {
      const engine = await getSyncEngine();
      // a copy that lives in memory would lose the note with the process: keep the card
      if (!isStoreDurable()) throw new LocalError(new Error('Copy not durable'));
      const place = shareNotePlace(await engine.rows('workspaces'));
      await createRow('notes', { body, ...place }, randomUuid());
    } catch (e) {
      toastSaveFailure(failKind(e));
      return false;
    } finally {
      saving.current = false;
    }
    // a newer share came in meanwhile: its card stays
    return mine === arrived.current;
  }, [draft.text]);

  return { text: draft.text, change, save };
}
