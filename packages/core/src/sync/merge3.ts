import { diffHunks, type Hunk } from './diff';

interface Side {
  lines: string[];
  hunk: Hunk;
}

/** The side's version of base[start,end): base lines with that side's hunks inside the range applied. */
function render(base: string[], side: Side[], start: number, end: number): string[] {
  const out: string[] = [];
  let at = start;
  for (const { lines, hunk } of side) {
    out.push(...base.slice(at, hunk.aStart), ...lines.slice(hunk.bStart, hunk.bEnd));
    at = hunk.aEnd;
  }
  out.push(...base.slice(at, end));
  return out;
}

const sameLines = (a: string[], b: string[]) =>
  a.length === b.length && a.every((x, i) => x === b[i]);

/** A stretch of base lines [start, end) that one side or both changed, with each side's hunks in it. */
interface Group {
  start: number;
  end: number;
  mine: Side[];
  theirs: Side[];
}

/** The changed stretches of base, in order: hunks that overlap (or insert at the same point) share one. */
function groups(b: string[], m: string[], t: string[]): Group[] {
  const tagged = [
    ...diffHunks(b, m).map((hunk) => ({ mine: true, lines: m, hunk })),
    ...diffHunks(b, t).map((hunk) => ({ mine: false, lines: t, hunk })),
  ].sort((x, y) => x.hunk.aStart - y.hunk.aStart || x.hunk.aEnd - y.hunk.aEnd);

  const out: Group[] = [];
  for (let i = 0; i < tagged.length;) {
    const first = tagged[i] as (typeof tagged)[number];
    const start = first.hunk.aStart;
    let end = first.hunk.aEnd;
    let j = i + 1;
    // two inserts at the same point clash; an insert touching a replaced range does not
    while (j < tagged.length) {
      const next = (tagged[j] as (typeof tagged)[number]).hunk;
      const clash =
        next.aStart < end || (next.aStart === end && next.aEnd === end && end === start);
      if (!clash) break;
      end = Math.max(end, next.aEnd);
      j++;
    }
    const group = tagged.slice(i, j);
    out.push({
      start,
      end,
      mine: group.filter((g) => g.mine),
      theirs: group.filter((g) => !g.mine),
    });
    i = j;
  }
  return out;
}

/**
 * Line-based three-way merge. Changes in different places combine and identical changes count
 * once. Where both sides changed the same lines differently the result is not clean and keeps
 * both versions, this computer's (mine) first.
 */
export function merge3(
  base: string,
  mine: string,
  theirs: string,
): { clean: boolean; text: string } {
  if (mine === theirs || theirs === base) return { clean: true, text: mine };
  if (mine === base) return { clean: true, text: theirs };

  const b = base.split('\n');
  const out: string[] = [];
  let clean = true;
  let at = 0;
  for (const g of groups(b, mine.split('\n'), theirs.split('\n'))) {
    out.push(...b.slice(at, g.start));
    if (!g.theirs.length) out.push(...render(b, g.mine, g.start, g.end));
    else if (!g.mine.length) out.push(...render(b, g.theirs, g.start, g.end));
    else {
      const a = render(b, g.mine, g.start, g.end);
      const c = render(b, g.theirs, g.start, g.end);
      if (sameLines(a, c)) out.push(...a);
      else {
        clean = false;
        out.push(...a, ...c);
      }
    }
    at = g.end;
  }
  out.push(...b.slice(at));
  return { clean, text: out.join('\n') };
}

/** The text as lines both sides agree on, and stretches where they differ and who changed them. */
export type Region =
  { same: string[] } | { mine: string[]; theirs: string[]; by: 'mine' | 'theirs' | 'both' };

/**
 * The same walk as `merge3`, kept as a list of regions instead of one text: a stretch only one
 * side changed shows that side's lines against the other side's unchanged ones, so what a clean
 * merge takes is the changed side of each region (both sides of a clash, this computer's first).
 */
export function mergeRegions(base: string, mine: string, theirs: string): Region[] {
  const b = base.split('\n');
  const out: Region[] = [];
  const same = (lines: string[]) => {
    if (lines.length) out.push({ same: lines });
  };
  let at = 0;
  for (const g of groups(b, mine.split('\n'), theirs.split('\n'))) {
    same(b.slice(at, g.start));
    const a = render(b, g.mine, g.start, g.end);
    const c = render(b, g.theirs, g.start, g.end);
    if (sameLines(a, c)) same(a);
    else {
      out.push({
        mine: a,
        theirs: c,
        by: g.mine.length && g.theirs.length ? 'both' : g.mine.length ? 'mine' : 'theirs',
      });
    }
    at = g.end;
  }
  same(b.slice(at));
  return out;
}
