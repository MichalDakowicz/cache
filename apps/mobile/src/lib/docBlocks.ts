import { classify, separatorAligns, type LineInfo } from '@cache/core';

/** The line (and table cell, -1 for a plain line) that has the caret. */
export interface DocActive {
  row: number;
  cell: number;
}

/**
 * What the doc list draws: one block per line, a whole table as one, and the meta line after the
 * title (the first line that is not an image).
 */
export type DocBlock =
  | { key: string; kind: 'line'; row: number }
  | { key: string; kind: 'table'; start: number; end: number }
  | { key: 'meta'; kind: 'meta' };

/** The blocks of a doc; `ids` are the stable line ids, so a line keeps its input while others move. */
export function docBlocks(infos: LineInfo[], ids: number[]): DocBlock[] {
  const out: DocBlock[] = [];
  const meta: DocBlock = { key: 'meta', kind: 'meta' };
  for (let row = 0; row < infos.length; row++) {
    const info = infos[row]!;
    if (info.kind === 'table') {
      let end = row;
      while (end < infos.length && infos[end]!.table === info.table) end++;
      out.push({ key: `t${ids[row]}`, kind: 'table', start: row, end });
      row = end - 1;
    } else {
      out.push({ key: `l${ids[row]}`, kind: 'line', row });
    }
    if (info.kind !== 'image' && !out.includes(meta)) out.push(meta);
  }
  if (!out.includes(meta)) out.push(meta);
  return out;
}

/** The index of the block that holds a line. */
export function blockOfRow(blocks: DocBlock[], row: number): number {
  return blocks.findIndex(
    (b) =>
      (b.kind === 'line' && b.row === row) || (b.kind === 'table' && row >= b.start && row < b.end),
  );
}

/** How many lines at the start and at the end of two texts are the same (never overlapping). */
function unchanged(old: readonly string[], next: readonly string[]) {
  let head = 0;
  while (head < old.length && head < next.length && old[head] === next[head]) head++;
  let tail = 0;
  while (
    tail < old.length - head &&
    tail < next.length - head &&
    old[old.length - 1 - tail] === next[next.length - 1 - tail]
  )
    tail++;
  return { head, tail };
}

/**
 * Line ids for the lines after an edit: lines that did not change keep theirs, the changed stretch
 * reuses the old ids by position (an input stays mounted, caret kept) and only extra lines get new ones.
 */
export function realignIds(
  old: readonly string[],
  ids: readonly number[],
  next: readonly string[],
  fresh: () => number,
): number[] {
  const { head, tail } = unchanged(old, next);
  const out = ids.slice(0, head);
  const oldMid = old.length - head - tail;
  for (let i = 0; i < next.length - head - tail; i++)
    out.push(i < oldMid ? ids[head + i]! : fresh());
  return out.concat(ids.slice(old.length - tail));
}

const columns = (lines: readonly string[], info: LineInfo | undefined) =>
  info?.kind === 'table' ? (separatorAligns(lines[info.table + 1] ?? '')?.length ?? 0) : 0;

/**
 * Where the caret line is after the whole text was replaced: the same line where it moved to,
 * only when it sits in the unchanged start or end of the text and still draws the same input
 * (prose with the same marker, or a table cell that is still shown). Anything less sure drops the
 * caret, so an input never holds text or a shape the doc no longer has.
 */
export function remapActive(
  active: DocActive | null,
  old: string[],
  next: string[],
): DocActive | null {
  if (!active) return null;
  const { head, tail } = unchanged(old, next);
  const row =
    active.row < head
      ? active.row
      : active.row >= old.length - tail
        ? active.row + next.length - old.length
        : -1;
  if (row < 0) return null;
  const was = classify(old)[active.row];
  const now = classify(next)[row];
  if (!was || !now || was.kind !== now.kind || was.marker !== now.marker) return null;
  if (active.cell >= 0 && active.cell >= columns(next, now)) return null;
  return { row, cell: active.cell };
}
