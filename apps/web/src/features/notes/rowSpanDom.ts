import { rowSpan, type bodyBlocks } from '@cache/core';
import { offsetOf } from './rowCaret';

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

/** The rows' span covered by the selection, or null when there is none or it leaves the rows. */
export function selectedRowSpan(box: HTMLElement, rows: bodyBlocks.Row[]): rowSpan.RowSpan | null {
  const sel = getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);
  const a = spotOf(box, rows, range.startContainer, range.startOffset);
  const b = spotOf(box, rows, range.endContainer, range.endOffset);
  return a && b ? rowSpan.orderRowSpan(rows, a, b) : null;
}
