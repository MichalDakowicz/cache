import { useEffect, useMemo, useRef } from 'react';
import type { SyncTable } from '@cache/core';
import { keepBoth, keepPicked, keepSide } from './conflictActions';
import { useMerging } from './conflictState';
import { findEditor } from './editorBus';
import { setFlipped, useFlipped } from './picksStore';
import { conflictFor, conflictKey } from './queuePolicy';
import {
  keepMineLabel,
  keepOtherLabel,
  primaryText,
  sheetSub,
  THIS_COMPUTER,
  whoLabel,
} from './sheetText';
import { atDefaults, effectiveExcluded, splitPieces, toggled } from './splitPieces';
import { splitRows, type SplitRow } from './splitRows';
import { useConflicts } from './useConflicts';
import { useOtherDevice } from './useOtherDevice';
import { useShownRow } from './useShownRow';

export interface SplitData {
  /** Which conflict this is, so a view that stays mounted knows when another one replaces it. */
  id: string;
  rows: SplitRow[];
  sub: string;
  heads: { mine: string; other: string };
  keepMine: string;
  keepOther: string;
  primary: string;
  /** Sides left out of the result (see `sideKey`). */
  excluded: ReadonlySet<string>;
  onToggle: (pick: string) => void;
  onKeepMine: () => void;
  onKeepOther: () => void;
  onPrimary: () => void;
}

/**
 * The split an open note or doc shows while it has a conflict waiting for a choice; null
 * otherwise (and while "Merged both" or "Kept your picks" can still be undone). Typing not saved
 * yet is put in the queue first, so this computer's column shows it. When the split ends the
 * caret goes back into the text.
 */
export function useSplit(table: SyncTable, id: string | null): SplitData | null {
  const conflict = conflictFor(useConflicts(), useMerging(), id ? { table, id } : null);
  const row = useShownRow(conflict ?? null);
  const other = useOtherDevice(conflict?.editedBy ?? null);
  const key = id ? conflictKey({ table, id }) : '';
  const flipped = useFlipped(key);

  const waiting = !!conflict;
  const was = useRef(waiting);
  useEffect(() => {
    if (waiting && id) void findEditor(table, id)?.flush();
    if (was.current && !waiting && id) {
      // the editor is shown again after the next paint
      requestAnimationFrame(() => findEditor(table, id)?.focus());
    }
    was.current = waiting;
  }, [waiting, table, id]);

  const mine = row?.body ?? conflict?.mine ?? '';
  const theirs = conflict?.theirs ?? '';
  const base = conflict?.base ?? null;
  const pieces = useMemo(() => splitPieces(mine, theirs, base), [mine, theirs, base]);
  const excluded = useMemo(() => effectiveExcluded(pieces, flipped), [pieces, flipped]);
  const rows = useMemo(
    () => splitRows(table, pieces, { mine, theirs }),
    [table, pieces, mine, theirs],
  );
  if (!conflict) return null;

  const all = atDefaults(pieces, flipped);
  return {
    id: key,
    rows,
    sub: sheetSub(other, conflict.mineOffline),
    heads: { mine: THIS_COMPUTER, other: whoLabel(other) },
    keepMine: keepMineLabel,
    keepOther: keepOtherLabel(other),
    primary: primaryText(all),
    excluded,
    onToggle: (pick) => setFlipped(key, toggled(flipped, pick)),
    onKeepMine: () => void keepSide(conflict, 'mine', other),
    onKeepOther: () => void keepSide(conflict, 'theirs', other),
    onPrimary: () => void (all ? keepBoth(conflict) : keepPicked(conflict, flipped)),
  };
}
