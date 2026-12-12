import type { ContentTable, SyncEngine, TextDraft } from '@cache/core';
import { isStaleNoteDraft } from '../../lib/draftKeys';
import {
  clearDocDraft,
  clearNoteDraft,
  docDraftIds,
  noteDraftIds,
  readDocDraft,
  readNoteDraft,
} from './drafts';
import { isStoreDurable } from './openStore';

interface DraftStore {
  table: ContentTable;
  ids: () => string[];
  read: (id: string) => TextDraft | null;
  clear: (id: string) => void;
}

const STORES: DraftStore[] = [
  { table: 'notes', ids: noteDraftIds, read: readNoteDraft, clear: clearNoteDraft },
  { table: 'docs', ids: docDraftIds, read: readDocDraft, clear: clearDocDraft },
];

async function sweep(engine: SyncEngine): Promise<void> {
  for (const store of STORES) {
    for (const id of store.ids()) {
      const draft = store.read(id);
      if (!draft) {
        // not a draft this build wrote: nothing reads it, so nothing keeps it
        store.clear(id);
        continue;
      }
      const row = await engine.row(store.table, id).catch(() => undefined);
      if (row === undefined) continue;
      const body = row && typeof row.body === 'string' ? { body: row.body } : null;
      if (
        isStaleNoteDraft(draft, body, {
          durable: isStoreDurable(),
          pulled: engine.status().pulledOnce,
        })
      )
        store.clear(id);
    }
  }
}

/**
 * Drops note and doc drafts that no longer matter: ones whose text is what the row holds now, or
 * whose row is gone once this copy has completed a full pull. Runs when sync starts and once more
 * when that first pull is in (the copy may be filled only then; a realtime change or push before
 * it does not count). Returns what stops it.
 */
export function dropStaleDrafts(engine: SyncEngine): () => void {
  let again = !engine.status().pulledOnce;
  const run = () => void sweep(engine).catch(() => undefined);
  run();
  const stop = engine.subscribe(() => {
    if (!again || !engine.status().pulledOnce) return;
    again = false;
    run();
  });
  return stop;
}
