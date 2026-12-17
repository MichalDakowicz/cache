import { useEffect, useMemo, useSyncExternalStore } from 'react';
import {
  atDefaults,
  conflictFor,
  conflictKey,
  effectiveExcluded,
  primaryText,
  splitPieces,
  splitRows,
  toggled,
  type Cell,
  type ContentTable,
  type Doc,
  type Note,
} from '@cache/core';
import { keepBoth, keepPicked, keepSide, merging, phoneText, picks } from './conflictEngine';
import { findEditor } from './editorRegistry';
import { useConflicts } from './useConflicts';
import { useOtherDevice } from './useOtherDevice';

export interface SplitData {
  /** This phone's lines and the other device's, each side listed once (a gap is not a line). */
  mine: Cell[];
  theirs: Cell[];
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

const real = (cells: Cell[]): Cell[] => cells.filter((c) => c.kind !== 'gap');

/**
 * The stacked view of an open note or doc while it has a conflict waiting for a choice; null
 * otherwise (and while "Merged both" or "Kept your picks" can still be undone). Typing not saved
 * yet is put in the queue first, so this phone's section shows it.
 */
export function useSplit(
  item: Pick<Note | Doc, 'id' | 'body'>,
  table: ContentTable = 'notes',
): SplitData | null {
  const merges = useSyncExternalStore(merging.subscribe, merging.get);
  const conflict = conflictFor(useConflicts(), merges, { table, id: item.id });
  const other = useOtherDevice(conflict?.editedBy ?? null);
  const key = conflictKey({ table, id: item.id });
  const flipped = useSyncExternalStore(picks.subscribe, () => picks.get(key));

  const waiting = !!conflict;
  useEffect(() => {
    if (waiting) void findEditor(table, item.id)?.flush();
  }, [waiting, table, item.id]);

  const mine = item.body;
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
    mine: real(rows.map((r) => r.left)),
    theirs: real(rows.map((r) => r.right)),
    sub: phoneText.sheetSub(other, conflict.mineOffline),
    heads: { mine: phoneText.mineHead, other: phoneText.whoLabel(other) },
    keepMine: phoneText.keepMineLabel,
    keepOther: phoneText.keepOtherLabel(other),
    primary: primaryText(all),
    excluded,
    onToggle: (pick) => picks.set(key, toggled(flipped, pick)),
    onKeepMine: () => void keepSide(conflict, 'mine', other),
    onKeepOther: () => void keepSide(conflict, 'theirs', other),
    onPrimary: () => void (all ? keepBoth(conflict) : keepPicked(conflict, flipped)),
  };
}
