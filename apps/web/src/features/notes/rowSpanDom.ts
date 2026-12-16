import { rowSpan, type bodyBlocks } from '@cache/core';
import { sideOf } from '../docs/rowPoint';
import { offsetOf } from './rowCaret';
import { isImageRow } from './imageRows';

type Spot = rowSpan.RowSpot;

/** A DOM position inside the rows as a row and a character of its text; null when it is outside. */
export function spotOf(
  box: HTMLElement,
  rows: bodyBlocks.Row[],
  node: Node,
  offset: number,
): Spot | null {
  if (!box.contains(node)) return null;
  const last = Math.max(rows.length - 1, 0);
  if (node === box) {
    const index = Math.min(offset, last);
    return { index, col: offset > last ? (rows[last]?.text.length ?? 0) : 0 };
  }
  let el: Node = node;
  while (el.parentNode !== box) el = el.parentNode!;
  const index = Array.prototype.indexOf.call(box.children, el);
  const rt = (el as HTMLElement).querySelector<HTMLElement>('.rt');
  const len = rows[index]?.text.length ?? 0;
  if (!rt || index < 0) return { index: Math.max(index, 0), col: 0 };
  if (rt.contains(node)) return { index, col: Math.min(offsetOf(rt, node, offset), len) };
  // a marker (box, dot, number) sits before the text
  return { index, col: node === el && offset > [...el.childNodes].indexOf(rt) ? len : 0 };
}

/**
 * The rows' span covered by the selection, or null when there is none or it leaves the rows. A drag
 * that began in the rows and runs past their top or bottom ends at the first or last character.
 */
export function selectedRowSpan(box: HTMLElement, rows: bodyBlocks.Row[]): rowSpan.RowSpan | null {
  const sel = getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);
  const began = sel.anchorNode !== null && box.contains(sel.anchorNode);
  const spot = (node: Node, offset: number): Spot | null => {
    if (began && !box.contains(node)) {
      if (sideOf(box, node, offset) === 'before') return { index: 0, col: 0 };
      const last = Math.max(rows.length - 1, 0);
      return { index: last, col: rows[last]?.text.length ?? 0 };
    }
    return spotOf(box, rows, node, offset);
  };
  const a = spot(range.startContainer, range.startOffset);
  const b = spot(range.endContainer, range.endOffset);
  if (!a || !b) return null;
  const span = rowSpan.orderRowSpan(rows, a, b);
  if (span.from.index === span.to.index) return span;
  // an image the selection reaches is taken whole: half a token line is nothing
  const { from, to } = span;
  const whole = (i: number) => !!rows[i] && isImageRow(rows[i]!);
  return {
    from: whole(from.index) ? { ...from, col: 0 } : from,
    to: whole(to.index) ? { ...to, col: rows[to.index]!.text.length } : to,
  };
}
