export type DiffLine = { kind: 'same' | 'mine' | 'theirs'; text: string };

/** A changed range: a[aStart,aEnd) became b[bStart,bEnd). */
export interface Hunk {
  aStart: number;
  aEnd: number;
  bStart: number;
  bEnd: number;
}

/** Past this many edits the middle is reported as one replaced block instead of an exact diff. */
const MAX_EDITS = 1500;

const SAME = 0;
const DEL = 1;
const INS = 2;

/** Myers' O(ND) shortest edit script over interned lines; null when it needs more than MAX_EDITS. */
function myers(a: number[], b: number[]): number[] | null {
  const n = a.length;
  const m = b.length;
  const max = Math.min(n + m, MAX_EDITS);
  const o = max + 1;
  const v = new Int32Array(2 * max + 3);
  const trace: Int32Array[] = [];
  let found = -1;
  for (let d = 0; d <= max && found < 0; d++) {
    trace.push(v.slice(o - d - 1, o + d + 2));
    for (let k = -d; k <= d; k += 2) {
      let x =
        k === -d || (k !== d && (v[o + k - 1] ?? 0) < (v[o + k + 1] ?? 0))
          ? (v[o + k + 1] ?? 0)
          : (v[o + k - 1] ?? 0) + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) {
        x++;
        y++;
      }
      v[o + k] = x;
      if (x >= n && y >= m) {
        found = d;
        break;
      }
    }
  }
  if (found < 0) return null;

  const ops: number[] = [];
  let x = n;
  let y = m;
  for (let d = found; d > 0; d--) {
    const prev = trace[d] as Int32Array;
    const k = x - y;
    const down = k === -d || (k !== d && (prev[k - 1 + d + 1] ?? 0) < (prev[k + 1 + d + 1] ?? 0));
    const prevK = down ? k + 1 : k - 1;
    const prevX = prev[prevK + d + 1] ?? 0;
    const prevY = prevX - prevK;
    const midX = down ? prevX : prevX + 1;
    while (x > midX) {
      ops.push(SAME);
      x--;
      y--;
    }
    ops.push(down ? INS : DEL);
    x = prevX;
    y = prevY;
  }
  while (x > 0) {
    ops.push(SAME);
    x--;
  }
  return ops.reverse();
}

/** The changed ranges between two line arrays, in order. */
export function diffHunks(a: string[], b: string[]): Hunk[] {
  let lo = 0;
  while (lo < a.length && lo < b.length && a[lo] === b[lo]) lo++;
  let aEnd = a.length;
  let bEnd = b.length;
  while (aEnd > lo && bEnd > lo && a[aEnd - 1] === b[bEnd - 1]) {
    aEnd--;
    bEnd--;
  }
  if (lo === aEnd && lo === bEnd) return [];

  const ids = new Map<string, number>();
  const intern = (s: string): number => {
    let id = ids.get(s);
    if (id === undefined) ids.set(s, (id = ids.size));
    return id;
  };
  const ops = myers(a.slice(lo, aEnd).map(intern), b.slice(lo, bEnd).map(intern));
  if (!ops) return [{ aStart: lo, aEnd, bStart: lo, bEnd }];

  const hunks: Hunk[] = [];
  let ai = lo;
  let bi = lo;
  let open: Hunk | null = null;
  for (const op of ops) {
    if (op === SAME) {
      open = null;
      ai++;
      bi++;
      continue;
    }
    if (!open) hunks.push((open = { aStart: ai, aEnd: ai, bStart: bi, bEnd: bi }));
    if (op === DEL) open.aEnd = ++ai;
    else open.bEnd = ++bi;
  }
  return hunks;
}

/** Line diff of a (mine) against b (theirs); in a replaced block all 'mine' lines come before the 'theirs' ones. */
export function diffLines(a: string, b: string): DiffLine[] {
  const al = a.split('\n');
  const bl = b.split('\n');
  const out: DiffLine[] = [];
  let ai = 0;
  for (const h of diffHunks(al, bl)) {
    for (; ai < h.aStart; ai++) out.push({ kind: 'same', text: al[ai] ?? '' });
    for (let i = h.aStart; i < h.aEnd; i++) out.push({ kind: 'mine', text: al[i] ?? '' });
    for (let i = h.bStart; i < h.bEnd; i++) out.push({ kind: 'theirs', text: bl[i] ?? '' });
    ai = h.aEnd;
  }
  for (; ai < al.length; ai++) out.push({ kind: 'same', text: al[ai] ?? '' });
  return out;
}
