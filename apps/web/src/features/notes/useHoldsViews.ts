import { useMemo } from 'react';
import { useSyncRows } from '../sync/useSyncRows';

/**
 * Whether Archive or Trash holds anything at all. Both are shared by every workspace, so an empty
 * workspace still has to reach them. Reads only while `enabled`: it is for the empty page.
 */
export function useHoldsViews(enabled: boolean): boolean {
  const notes = useSyncRows('notes', enabled).rows;
  const docs = useSyncRows('docs', enabled).rows;
  return useMemo(
    () =>
      enabled &&
      (notes.some((r) => r.archived_at != null || r.trashed_at != null) ||
        docs.some((r) => r.trashed_at != null)),
    [enabled, notes, docs],
  );
}
