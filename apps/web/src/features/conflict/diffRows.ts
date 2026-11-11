import { diffLines, type SyncTable } from '@cache/core';

export interface DiffRow {
  kind: 'same' | 'del' | 'add';
  /** The `.d-who` label: empty on an unchanged line. */
  who: string;
  text: string;
  /** A ticked checklist item (notes only): shown struck and faint. */
  done: boolean;
}

const ITEM = /^\s*[-*+]\s+\[([ xX])\]\s?/;
const KIND = { same: 'same', mine: 'del', theirs: 'add' } as const;

/** A note's checklist line reads as its item text; a doc's line is shown as written. */
function shown(table: SyncTable, line: string): { text: string; done: boolean } {
  const item = table === 'notes' ? ITEM.exec(line) : null;
  return item
    ? { text: line.slice(item[0].length), done: item[1] !== ' ' }
    : { text: line, done: false };
}

/** This computer's text against the other device's, one row per line. */
export function diffRows(
  table: SyncTable,
  mine: string,
  theirs: string,
  labels: { mine: string; other: string },
): DiffRow[] {
  return diffLines(mine, theirs).map((line) => ({
    kind: KIND[line.kind],
    who: line.kind === 'mine' ? labels.mine : line.kind === 'theirs' ? labels.other : '',
    ...shown(table, line.text),
  }));
}
