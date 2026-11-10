import { primeKeepalive } from '@cache/core';
import { readDraft, type DraftKind } from '../docs/draft';
import { createPendingSaver, type PendingSaver } from './pendingSaver';
import { toastSaveFailure } from './saveToast';

export interface SaverEntry {
  id: string;
  saver: PendingSaver;
  mounts: number;
  write: (body: string) => Promise<void>;
}

/**
 * One saver per note (or doc) id for the whole page. An editor that mounts again finds the
 * same saver, so an older failed save can never come back over newer text, and a saver that
 * still has text to retry outlives its editor. It is dropped once nothing is pending and no
 * editor is open.
 */
export function createSaverRegistry(
  kind: DraftKind,
  delay: number,
  beacon: (id: string, body: string) => boolean,
) {
  const entries = new Map<string, SaverEntry>();

  const drop = (entry: SaverEntry) => {
    if (entry.mounts > 0 || entry.saver.busy()) return;
    entry.saver.dispose();
    if (entries.get(entry.id) === entry) entries.delete(entry.id);
  };

  const create = (id: string): SaverEntry => {
    const entry: SaverEntry = {
      id,
      mounts: 0,
      write: () => Promise.reject(new Error('no writer yet')),
      saver: createPendingSaver((body) => entry.write(body), delay, {
        draft: { kind, id },
        onError: toastSaveFailure,
        beacon: (body) => beacon(id, body),
        onIdle: () => drop(entry),
      }),
    };
    entries.set(id, entry);
    return entry;
  };

  return {
    /**
     * The entry for this id, made on first use; `write` is how it saves from now on. A draft
     * that is still stored was never confirmed saved, so it becomes the pending text again.
     */
    acquire(id: string, write: (body: string) => Promise<void>): SaverEntry {
      primeKeepalive();
      const known = entries.get(id);
      const entry = known ?? create(id);
      entry.write = write;
      if (!known) {
        const draft = readDraft(kind, id);
        if (draft !== null) entry.saver.set(draft);
      }
      return entry;
    },
    /** An editor on this entry is open until the returned function is called. */
    mount(entry: SaverEntry): () => void {
      // React's dev remount runs the release before the next mount: the entry must be findable
      entries.set(entry.id, entry);
      entry.mounts += 1;
      return () => {
        entry.mounts -= 1;
        drop(entry);
      };
    },
    find: (id: string): PendingSaver | undefined => entries.get(id)?.saver,
  };
}
