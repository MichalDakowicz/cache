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
        pulled: engine.status().pulledOnce,
      })
    )
      clearNoteDraft(id);
  }
}

/**
 * Drops the note drafts that no longer matter: ones whose text is what the row holds now, or whose
 * row is gone once this copy has completed a full pull. Runs when sync starts and once more when
 * that first pull is in (the copy may be filled only then; a realtime change or push before it does
 * not count). Returns what stops it.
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
