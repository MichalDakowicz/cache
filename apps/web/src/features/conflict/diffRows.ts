import { diffLines, type DiffLine, type SyncTable } from '@cache/core';
import { splitNote } from '../notes/noteText';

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

const firstLine = (text: string): string => text.split('\n', 1)[0] ?? '';

/** What follows the first line; null when there is nothing after it. */
const afterFirst = (text: string): string | null => {
  const at = text.indexOf('\n');
  return at < 0 ? null : text.slice(at + 1);
};

/**
 * The lines to compare. A note's title line that both sides share is left out, so the board
 * starts at the items; a title that differs is shown like any other line.
 */
function linesToShow(table: SyncTable, mine: string, theirs: string): DiffLine[] {
  const sharedTitle =
    table === 'notes' && splitNote(mine).title !== '' && firstLine(mine) === firstLine(theirs);
  if (!sharedTitle) return diffLines(mine, theirs);
  const a = afterFirst(mine);
  const b = afterFirst(theirs);
  if (a === null && b === null) return [];
  // a side with nothing after its title is no lines at all, not one empty line
  const lines = diffLines(a ?? '', b ?? '');
  const empty = a === null ? 'mine' : b === null ? 'theirs' : null;
  const at = empty ? lines.findIndex((l) => l.kind === empty && l.text === '') : -1;
  return at < 0 ? lines : lines.filter((_, i) => i !== at);
}

/** This computer's text against the other device's, one row per line. */
export function diffRows(
  table: SyncTable,
  mine: string,
  theirs: string,
  labels: { mine: string; other: string },
): DiffRow[] {
  return linesToShow(table, mine, theirs).map((line) => ({
    kind: KIND[line.kind],
    who: line.kind === 'mine' ? labels.mine : line.kind === 'theirs' ? labels.other : '',
    ...shown(table, line.text),
  }));
}
