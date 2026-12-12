import type { LocalStore } from '../../sync/localStore';
import type { ContentTable, SyncTable, ViewRow } from '../../sync/types';

/** The device's local copy as AI retrieval sees it: its rows, and the store the vectors live in. */
export interface OwnCopy {
  store: Pick<
    LocalStore,
    'getPieceItems' | 'getPieces' | 'writePieces' | 'clearPieces' | 'getMeta' | 'setMeta'
  >;
  rows(table: SyncTable): Promise<ViewRow[]>;
}

type Provider = () => Promise<OwnCopy | null>;
let provider: Provider = async () => null;

/** The app says where the local copy is; null from it means there is none (signed out, wiped). */
export function setOwnCopyProvider(fn: Provider): void {
  provider = fn;
}

export const ownCopy = (): Promise<OwnCopy | null> => provider().catch(() => null);

/** What a vector sync may keep: notes and docs that are not in the trash and not kept out of AI. */
export function eligibleKeys(rows: Record<ContentTable, ViewRow[]>): Set<string> {
  const keys = new Set<string>();
  for (const table of ['notes', 'docs'] as const) {
    for (const r of rows[table]) {
      if (r.trashed_at == null && r.ai_excluded !== true) keys.add(`${table}:${r.id}`);
    }
  }
  return keys;
}

export async function readEligible(copy: Pick<OwnCopy, 'rows'>): Promise<Set<string>> {
  const [notes, docs] = await Promise.all([copy.rows('notes'), copy.rows('docs')]);
  return eligibleKeys({ notes, docs });
}
