import type { SyncConflict } from '@cache/core';
import { diffRows, type DiffRow } from './diffRows';
import {
  itemTitle,
  keepOtherLabel,
  sheetHeading,
  sheetSub,
  THIS_COMPUTER,
  whoLabel,
} from './sheetText';

export interface SheetModel {
  conflict: SyncConflict;
  heading: string;
  sub: string;
  rows: DiffRow[];
  keepOther: string;
  /** The other device's name, null when it is not known. */
  other: string | null;
}

/** The row as this computer shows it now (it includes typing since the clash); null before it is read. */
export interface ShownRow {
  title: string;
  body: string;
}

export function sheetModel(
  conflict: SyncConflict,
  row: ShownRow | null,
  other: string | null,
): SheetModel {
  const mine = row?.body ?? conflict.mine;
  return {
    conflict,
    heading: sheetHeading(itemTitle(conflict.table, mine, row?.title ?? '')),
    sub: sheetSub(other, conflict.mineOffline === true),
    rows: diffRows(conflict.table, mine, conflict.theirs, {
      mine: THIS_COMPUTER,
      other: whoLabel(other),
    }),
    keepOther: keepOtherLabel(other),
    other,
  };
}
