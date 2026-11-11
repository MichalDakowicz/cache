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
  const m = mine.split('\n');
  const t = theirs.split('\n');
  const tagged = [
    ...diffHunks(b, m).map((hunk) => ({ mine: true, lines: m, hunk })),
    ...diffHunks(b, t).map((hunk) => ({ mine: false, lines: t, hunk })),
  ].sort((x, y) => x.hunk.aStart - y.hunk.aStart || x.hunk.aEnd - y.hunk.aEnd);

  const out: string[] = [];
  let clean = true;
  let at = 0;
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
    const mineSide = group.filter((g) => g.mine);
    const theirSide = group.filter((g) => !g.mine);
    out.push(...b.slice(at, start));
    if (!theirSide.length) out.push(...render(b, mineSide, start, end));
    else if (!mineSide.length) out.push(...render(b, theirSide, start, end));
    else {
      const a = render(b, mineSide, start, end);
      const c = render(b, theirSide, start, end);
      if (sameLines(a, c)) out.push(...a);
      else {
        clean = false;
        out.push(...a, ...c);
      }
    }
    at = end;
    i = j;
  }
  out.push(...b.slice(at));
  return { clean, text: out.join('\n') };
}
