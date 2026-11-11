import { primeKeepalive, type SyncTable } from '@cache/core';
import { readDraft, type DraftKind } from '../docs/draft';
import type { Base } from '../sync/writes';
import { getSyncEngine, isLocalCopyDurable } from '../sync/syncInstance';
import { settleDraft, type DraftKeeperDeps } from './draftKeeper';
import { createPendingSaver, type PendingSaver } from './pendingSaver';
import { toastSaveFailure } from './saveToast';

export interface SaverEntry {
  id: string;
  saver: PendingSaver;
  mounts: number;
  /** The version of the row the open editor was given; its saves are judged against it. */
  base: Base | null;
  write: (body: string, base: Base | null) => Promise<void>;
}

const TABLE: Record<DraftKind, SyncTable> = { note: 'notes', doc: 'docs' };

function liveDeps(kind: DraftKind, id: string): DraftKeeperDeps {
  return {
    durable: isLocalCopyDurable,
    pending: async () => !!(await (await getSyncEngine()).row(TABLE[kind], id))?.pending,
    subscribe: (fn) => {
      let stop: (() => void) | undefined;
      let off = false;
      void getSyncEngine().then((engine) => {
        if (!off) stop = engine.subscribe(fn);
      });
      return () => {
        off = true;
        stop?.();
      };
    },
  };
}

/**
 * One saver per note (or doc) id for the whole page. An editor that mounts again finds the
 * same saver, so an older failed save can never come back over newer text, and a saver that
 * still has text to retry outlives its editor. It is dropped once nothing is pending and no
 * editor is open.
 */
export function createSaverRegistry(kind: DraftKind, delay: number) {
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
      base: null,
      write: () => Promise.reject(new Error('no writer yet')),
      saver: createPendingSaver((body) => entry.write(body, entry.base), delay, {
        draft: { kind, id },
        onError: toastSaveFailure,
        keepDraft: (body) => settleDraft(liveDeps(kind, id), kind, id, body),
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
     * `base` is what the editor was given; text still pending from an earlier editor keeps the
     * base that text was written on.
     */
    acquire(
      id: string,
      write: (body: string, base: Base | null) => Promise<void>,
      base: Base | null,
    ): SaverEntry {
      primeKeepalive();
      const known = entries.get(id);
      const entry = known ?? create(id);
      entry.write = write;
      if (!known || entry.saver.peek() === null) entry.base = base;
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
