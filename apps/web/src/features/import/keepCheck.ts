import { markKeepDuplicates, type ImportNote, type KeepRow, type SyncEngine } from '@cache/core';

/** The notes marked against what this device holds right now (archived and trashed included). */
export async function markAgainstCopy(
  engine: Pick<SyncEngine, 'rows'>,
  notes: ImportNote[],
): Promise<KeepRow[]> {
  const known = (await engine.rows('notes')).map((r) => String(r.body ?? ''));
  return markKeepDuplicates(notes, known);
}

/**
 * Marks duplicates, but only against a copy that has been pulled from the server at least once:
 * a fresh or wiped browser holds nothing yet, and every note would look new. One pull is tried
 * first; null when the copy is still unpulled (the server is out of reach).
 */
export async function checkKeepRows(
  engine: Pick<SyncEngine, 'rows' | 'status' | 'pull'>,
  notes: ImportNote[],
): Promise<KeepRow[] | null> {
  if (!engine.status().pulledOnce) {
    await engine.pull();
    if (!engine.status().pulledOnce) return null;
  }
  return markAgainstCopy(engine, notes);
}
