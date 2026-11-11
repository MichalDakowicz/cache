import type { SyncTable } from '@cache/core';
import { splitNote } from '../notes/noteText';
import { sideKey, type Piece } from './splitPieces';

export type Shape = 'line' | 'title' | 'heading' | 'item';

/** One side of one row. A gap is where the other side has a line this side lacks. */
export interface Cell {
  kind: 'same' | 'del' | 'add' | 'gap';
  shape: Shape;
  /** The text as shown: a checklist line without its marker, a heading without its #. */
  text: string;
  /** The heading marker, shown faint before the text. */
  mark: string;
  /** A ticked checklist item: shown struck and faint. */
  done: boolean;
  /** What a click on this cell toggles (see `sideKey`); null on an unchanged line or a gap. */
  pick: string | null;
}

export interface SplitRow {
  left: Cell;
  right: Cell;
}

type Look = Pick<Cell, 'shape' | 'text' | 'mark' | 'done'>;

const ITEM = /^\s*[-*+]\s+\[([ xX])\]\s?/;
const HEADING = /^(#{1,6})\s+(.*)$/;

const GAP: Cell = { kind: 'gap', shape: 'line', text: '', mark: '', done: false, pick: null };

/**
 * One line as the note or doc shows it. A note's first line is its title (unless it opens with
 * a list or a code block, see `splitNote`); a doc's heading keeps its # as a faint mark.
 */
function look(table: SyncTable, line: string, title: boolean): Look {
  if (title) return { shape: 'title', text: line, mark: '', done: false };
  const item = ITEM.exec(line);
  if (item) {
    return { shape: 'item', text: line.slice(item[0].length), mark: '', done: item[1] !== ' ' };
  }
  const heading = table === 'docs' ? HEADING.exec(line) : null;
  if (heading) {
    return { shape: 'heading', text: heading[2] ?? '', mark: heading[1] ?? '', done: false };
  }
  return { shape: 'line', text: line, mark: '', done: false };
}

/**
 * The pieces as rows aligned across the two columns: an unchanged line is one row; a change
 * takes as many rows as its longer side, the shorter side padded with gaps.
 */
export function splitRows(
  table: SyncTable,
  pieces: Piece[],
  texts: { mine: string; theirs: string },
): SplitRow[] {
  const titled = {
    mine: table === 'notes' && splitNote(texts.mine).title !== '',
    theirs: table === 'notes' && splitNote(texts.theirs).title !== '',
  };
  const at = { mine: 0, theirs: 0 };
  const read = (
    who: 'mine' | 'theirs',
    line: string,
    kind: Cell['kind'],
    pick: string | null,
  ): Cell => {
    const first = at[who]++ === 0;
    return { kind, pick, ...look(table, line, first && titled[who]) };
  };

  const rows: SplitRow[] = [];
  for (const piece of pieces) {
    if ('same' in piece) {
      rows.push({
        left: read('mine', piece.same, 'same', null),
        right: read('theirs', piece.same, 'same', null),
      });
      continue;
    }
    const { id, mine, theirs } = piece.change;
    for (let i = 0; i < Math.max(mine.length, theirs.length); i++) {
      const m = mine[i];
      const t = theirs[i];
      rows.push({
        left: m === undefined ? GAP : read('mine', m, 'del', sideKey('mine', id)),
        right: t === undefined ? GAP : read('theirs', t, 'add', sideKey('theirs', id)),
      });
    }
  }
  return rows;
}
