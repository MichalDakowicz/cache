import { offsetOf } from '../notes/rowCaret';
import { orderSpan, type Span, type Spot } from './docSpan';

type End = 'start' | 'end';

const findLast = <T>(items: T[], test: (item: T) => boolean): T | undefined =>
  [...items].reverse().find(test);

const hostOf = (node: Node): HTMLElement | null =>
  (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>('[data-r]') ?? null;

/** The shown text pieces of a line, each with the raw offset it starts at. */
function pieces(block: HTMLElement): { text: Text; at: number }[] {
  const found: { text: Text; at: number }[] = [];
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const host = hostOf(n);
    if (host && block.contains(host)) found.push({ text: n as Text, at: Number(host.dataset.r) });
  }
  return found;
}

/** A DOM position on a shown line (or between its pieces) as a raw column. */
function shownCol(block: HTMLElement, node: Node, offset: number, end: End, len: number): number {
  const all = pieces(block);
  const own = all.find((p) => p.text === node);
  if (own) return Math.min(own.at + offset, len);
  if (all.length === 0) return end === 'start' ? 0 : len;
  const probe = document.createRange();
  probe.setStart(node, offset);
  if (end === 'start') {
    // the first piece that starts at or after the position
    const next = all.find((p) => probe.comparePoint(p.text, 0) >= 0);
    return next ? Math.min(next.at, len) : len;
  }
  const prev = findLast(all, (p) => probe.comparePoint(p.text, p.text.length) <= 0);
  return prev ? Math.min(prev.at + prev.text.length, len) : Math.min(all[0]!.at, len);
}

/** The child of the doc that holds a DOM position: a shown or edited line, or a whole table. */
function blockAt(prose: HTMLElement, node: Node): HTMLElement | null {
  let el: Node | null = node;
  while (el && el.parentNode !== prose) el = el.parentNode;
  return el instanceof HTMLElement ? el : null;
}

/**
 * Where a DOM position inside the doc is in its markdown. The line being edited holds its raw
 * text; shown lines map through their pieces; a table counts whole (the span starts before it or
 * ends after it), since its cells are not lines of text.
 */
export function spotOf(
  prose: HTMLElement,
  lines: string[],
  node: Node,
  offset: number,
  end: End,
): Spot | null {
  if (!prose.contains(node)) return null;
  const last = Math.max(lines.length - 1, 0);
  let block: HTMLElement | null;
  if (node === prose) {
    block = (prose.children[offset] as HTMLElement | undefined) ?? null;
    if (!block) return { row: last, col: lines[last]?.length ?? 0 };
    node = block;
    offset = 0;
  } else block = blockAt(prose, node);
  if (!block) return null;
  const row = Number(block.dataset.row);
  if (block.classList.contains('tbl')) {
    const to = row + block.querySelectorAll('tr').length;
    return end === 'start' ? { row, col: 0 } : { row: to, col: lines[to]?.length ?? 0 };
  }
  const len = lines[row]?.length ?? 0;
  const ed = block.querySelector<HTMLElement>('.ed');
  if (ed) {
    const col = ed.contains(node) ? offsetOf(ed, node, offset) : offset === 0 ? 0 : len;
    return { row, col: Math.min(col, len) };
  }
  return { row, col: shownCol(block, node, offset, end, len) };
}

/** The doc's span covered by the selection, or null when there is none or it leaves the doc. */
export function selectedSpan(prose: HTMLElement, lines: string[]): Span | null {
  const sel = getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
  const range = sel.getRangeAt(0);
  const from = spotOf(prose, lines, range.startContainer, range.startOffset, 'start');
  const to = spotOf(prose, lines, range.endContainer, range.endOffset, 'end');
  return from && to ? orderSpan(lines, from, to) : null;
}

/** The DOM position of a column on a shown line: the inverse of spotOf. */
export function domPoint(prose: HTMLElement, spot: Spot): [Node, number] {
  const blocks = [...prose.children] as HTMLElement[];
  const block = findLast(blocks, (b) => Number(b.dataset.row) <= spot.row) ?? prose;
  const all = pieces(block);
  const hit = all.find((p) => spot.col <= p.at + p.text.length) ?? all[all.length - 1];
  if (!hit) return [block, 0];
  return [hit.text, Math.min(Math.max(spot.col - hit.at, 0), hit.text.length)];
}

/** The column of the selection's anchor inside the line being edited, with that line's index. */
export function anchorInEdit(ed: HTMLElement): Spot | null {
  const sel = getSelection();
  const row = ed.closest<HTMLElement>('[data-row]');
  if (!sel?.anchorNode || !row || !ed.contains(sel.anchorNode)) return null;
  return { row: Number(row.dataset.row), col: offsetOf(ed, sel.anchorNode, sel.anchorOffset) };
}
