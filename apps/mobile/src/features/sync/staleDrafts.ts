import type { SyncEngine } from '@cache/core';
import { isStaleNoteDraft } from '../../lib/draftKeys';
import { clearNoteDraft, noteDraftIds, readNoteDraft } from './drafts';
import { isStoreDurable } from './openStore';

async function sweep(engine: SyncEngine): Promise<void> {
  for (const id of noteDraftIds()) {
    const draft = readNoteDraft(id);
    if (!draft) {
      // not a draft this build wrote: nothing reads it, so nothing keeps it
      clearNoteDraft(id);
      continue;
    }
    const row = await engine.row('notes', id).catch(() => undefined);
    if (row === undefined) continue;
    const body = row && typeof row.body === 'string' ? { body: row.body } : null;
    if (
      isStaleNoteDraft(draft, body, {
        durable: isStoreDurable(),
        pulled: engine.status().lastSyncedAt !== null,
      })
    )
      clearNoteDraft(id);
  }
}

/**
 * Drops the note drafts that no longer matter: ones whose text is what the row holds now, or whose
 * row is gone once the copy has had its first answer. Runs when sync starts and once more when the first answer from the server is in
 * (the copy may be filled only then). Returns what stops it.
 */
export function dropStaleDrafts(engine: SyncEngine): () => void {
  let again = engine.status().lastSyncedAt === null;
  const run = () => void sweep(engine).catch(() => undefined);
  run();
  const stop = engine.subscribe(() => {
    if (!again || engine.status().lastSyncedAt === null) return;
    again = false;
    run();
  });
  return stop;
}
