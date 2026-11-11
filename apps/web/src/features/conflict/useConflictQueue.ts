import { useEffect, useRef } from 'react';
import type { SyncConflict } from '@cache/core';
import { useOpenTarget } from '../../lib/useRoute';
import { reopen, useHeld } from './conflictState';
import { conflictKey, pickConflict, type OpenItem } from './queuePolicy';

/** The one conflict to show now: the open note or doc's first, else the first waiting. */
export function useConflictQueue(conflicts: SyncConflict[]): SyncConflict | null {
  const target = useOpenTarget();
  const open: OpenItem | null = target
    ? { table: target.kind === 'note' ? 'notes' : 'docs', id: target.id }
    : null;
  const held = useHeld();
  const current = useRef<string | null>(null);

  // opening a note or doc brings its dismissed conflict back
  const openKey = open && conflictKey(open);
  useEffect(() => {
    reopen(open);
    // keyed on the open item, not on the object
  }, [openKey]);

  const shown = pickConflict(conflicts, held, open, current.current);
  current.current = shown ? conflictKey(shown) : null;
  return shown;
}
