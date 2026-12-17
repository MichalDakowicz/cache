import { offsetOf } from '../notes/rowCaret';
import { orderSpan, type Span, type Spot } from './docSpan';
import { classify } from '@cache/core';
import { sideOf } from './rowPoint';

type End = 'start' | 'end';

const findLast = <T>(items: T[], test: (item: T) => boolean): T | undefined =>
  [...items].reverse().find(test);

const hostOf = (node: Node): HTMLElement | null =>
  (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>('[data-r]') ?? null;

/** The shown text pieces of a line, each with the raw offset it starts at. */
function pieces(block: HTMLElement): Piece[] {
  const found: Piece[] = [];
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const host = hostOf(n);
    if (host && block.contains(host)) found.push({ text: n as Text, at: Number(host.dataset.r) });
  }
  return found;
}

type Piece = { text: Text; at: number };

/** Whether the range takes in a token whole: its last piece for a start, its first for an end. */
function covers(range: Range | undefined, inside: Piece[], end: End): boolean {
  if (!range) return false;
  const first = inside[0]!.text;
  const last = inside[inside.length - 1]!.text;
  return end === 'start'
    ? range.comparePoint(last, last.length) !== 1
    : range.comparePoint(first, 0) !== -1;
}

/**
 * The raw column at one edge of a shown piece. A selection that stops short of a token's far side
 * keeps to the shown text (`wor` of `**world**`); one that takes the token whole takes its
 * delimiters in (`world` is `**world**`), and a boundary that lies outside a token steps past them.
 */
function edgeCol(
  block: HTMLElement,
  all: Piece[],
  p: Piece,
  trailing: boolean,
  end: End,
  range: Range | undefined,
): number {
  let col = p.at + (trailing ? p.text.length : 0);
  const inward = trailing === (end === 'end');
  for (let el = hostOf(p.text); el && block.contains(el); el = el.parentElement?.closest('[data-r]') ?? null) {
    const inside = all.filter((q) => el.contains(q.text));
    if ((trailing ? inside[inside.length - 1] : inside[0]) !== p) break;
    if (inward && !covers(range, inside, end)) break;
    const edge = trailing ? el.dataset.c : el.dataset.o;
    if (edge !== undefined) col = Number(edge);
  }
  return col;
}

/** Whether the range runs into a neighbouring piece: past the start of the next, before the end of the previous. */
function runsInto(range: Range, p: Piece, next: boolean): boolean {
  const edge = document.createRange();
  edge.setStart(p.text, next ? 0 : p.text.length);
  return next
    ? range.compareBoundaryPoints(Range.START_TO_END, edge) > 0
    : range.compareBoundaryPoints(Range.END_TO_START, edge) < 0;
}

/** A DOM position on a shown line (or between its pieces) as a raw column. */
function shownCol(
  block: HTMLElement,
  node: Node,
  offset: number,
  end: End,
  len: number,
  range: Range | undefined,
): number {
  const all = pieces(block);
  const own = all.find((p) => p.text === node);
  if (own) {
    const i = all.indexOf(own);
    const atEnd = offset >= own.text.length;
    if (offset === 0 || atEnd) {
      // browsers often anchor at the edge of the neighbouring piece: when the range really runs
      // into that piece, resolve there so a partly taken token doesn't lend its delimiters
      const over = atEnd ? all[i + 1] : all[i - 1];
      const enters = over && range && end === (atEnd ? 'start' : 'end') && runsInto(range, over, atEnd);
      const [at, trailing] = enters ? [over, !atEnd] : [own, atEnd];
      return Math.min(edgeCol(block, all, at, trailing, end, range), len);
    }
    return Math.min(own.at + offset, len);
  }
  if (all.length === 0) return end === 'start' ? 0 : len;
  const probe = document.createRange();
  probe.setStart(node, offset);
  if (end === 'start') {
    // the first piece that starts at or after the position
    const next = all.find((p) => probe.comparePoint(p.text, 0) >= 0);
    return next ? Math.min(edgeCol(block, all, next, false, end, range), len) : len;
  }
  const prev = findLast(all, (p) => probe.comparePoint(p.text, p.text.length) <= 0);
  return Math.min(edgeCol(block, all, prev ?? all[0]!, prev !== undefined, end, range), len);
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
  range?: Range,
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
  return { row, col: shownCol(block, node, offset, end, len, range) };
}

/**
 * The doc's span covered by the selection, or null when there is none or it leaves the doc. A drag
 * that began in the doc and runs past its top or bottom ends at the first or last character.
 */
export function selectedSpan(prose: HTMLElement, lines: string[], raw?: Spot | null): Span | null {
  const sel = getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
  const range = sel.getRangeAt(0);
  const began = sel.anchorNode !== null && prose.contains(sel.anchorNode);
  const spot = (node: Node, offset: number, end: End): Spot | null => {
    if (began && !prose.contains(node)) {
      if (sideOf(prose, node, offset) === 'before') return { row: 0, col: 0 };
      const last = Math.max(lines.length - 1, 0);
      return { row: last, col: lines[last]?.length ?? 0 };
    }
    return spotOf(prose, lines, node, offset, end, range);
  };
  let from = spot(range.startContainer, range.startOffset, 'start');
  let to = spot(range.endContainer, range.endOffset, 'end');
  if (!from || !to) return null;
  // a drag that began in the raw editor keeps its raw anchor column, not the shown spot it maps to
  const anchored = (n: Node, o: number) => !!raw && sel.anchorNode === n && sel.anchorOffset === o;
  const rawFrom = anchored(range.startContainer, range.startOffset);
  if (rawFrom) from = raw!;
  else if (anchored(range.endContainer, range.endOffset)) to = raw!;
  // a shown start takes its block marker (`## `, `- `) along only when the span goes on to later
  // rows or takes the whole row; a part of one row stays on the shown text
  const marker = classify(lines)[from.row]?.marker ?? 0;
  const whole = from.row === to.row && to.col >= (lines[to.row]?.length ?? 0);
  if (!rawFrom && from.col <= marker && (from.row < to.row || whole)) from = { row: from.row, col: 0 };
  return orderSpan(lines, from, to);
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
