import { diffLines, mergeRegions } from '@cache/core';

export type Side = 'mine' | 'theirs';

/** Consecutive changed lines: this computer's and the other device's, paired by position. */
export interface Change {
  mine: string[];
  theirs: string[];
  /** Who changed these lines since the version both started from; `both` is a clash. */
  by: Side | 'both';
  /** What names each side in the set of picks (see `sideKey`). */
  keys: { mine: string; theirs: string };
}

export type Piece = { same: string } | { change: Change };

/** What names one side of one change: its side, its lines and which of the equal ones it is. */
export const sideKey = (side: Side, lines: string[], occurrence: number): string =>
  `${side === 'mine' ? 'm' : 't'}${occurrence}\n${lines.join('\n')}`;

/**
 * The text as unchanged lines and changes. In a changed block the lines both sides have a
 * counterpart for form one change; the lines one side has extra are a one-sided change of
 * their own, so an addition can be taken or left without touching the rest. With the version
 * both started from (`base`) each change knows who made it, found the way the line merge finds
 * it; without it every change is a clash.
 */
export function splitPieces(mine: string, theirs: string, base: string | null = null): Piece[] {
  const seen = new Map<string, number>();
  const key = (side: Side, lines: string[]): string => {
    const same = sideKey(side, lines, 0);
    const n = seen.get(same) ?? 0;
    seen.set(same, n + 1);
    return sideKey(side, lines, n);
  };
  const change = (m: string[], t: string[], by: Change['by']): Piece => ({
    change: { mine: m, theirs: t, by, keys: { mine: key('mine', m), theirs: key('theirs', t) } },
  });
  const parts = (m: string[], t: string[], by: Change['by']): Piece[] => {
    const paired = Math.min(m.length, t.length);
    const out: Piece[] = [];
    if (paired > 0) out.push(change(m.slice(0, paired), t.slice(0, paired), by));
    if (m.length > paired || t.length > paired) {
      out.push(change(m.slice(paired), t.slice(paired), by));
    }
    return out;
  };

  if (base !== null) {
    return mergeRegions(base, mine, theirs).flatMap((r) =>
      'same' in r ? r.same.map((line): Piece => ({ same: line })) : parts(r.mine, r.theirs, r.by),
    );
  }
  const out: Piece[] = [];
  let run: { mine: string[]; theirs: string[] } | null = null;
  const close = () => {
    if (run) out.push(...parts(run.mine, run.theirs, 'both'));
    run = null;
  };
  for (const line of diffLines(mine, theirs)) {
    if (line.kind === 'same') {
      close();
      out.push({ same: line.text });
    } else {
      run ??= { mine: [], theirs: [] };
      (line.kind === 'mine' ? run.mine : run.theirs).push(line.text);
    }
  }
  close();
  return out;
}

/** Every side that can be picked: a side with no lines in its change has nothing to pick. */
export function pickableKeys(pieces: Piece[]): string[] {
  return pieces.flatMap((p) =>
    'change' in p
      ? [
          ...(p.change.mine.length ? [p.change.keys.mine] : []),
          ...(p.change.theirs.length ? [p.change.keys.theirs] : []),
        ]
      : [],
  );
}

/**
 * The sides that start left out: in a change only one side made, the other side shows the old
 * lines, which nobody wanted to keep. In a clash both start in.
 */
export function defaultExcluded(pieces: Piece[]): ReadonlySet<string> {
  const out = new Set<string>();
  for (const p of pieces) {
    if (!('change' in p) || p.change.by === 'both') continue;
    out.add(p.change.by === 'mine' ? p.change.keys.theirs : p.change.keys.mine);
  }
  return out;
}

/**
 * The sides left out once the person's picks are applied. `flipped` holds the sides whose box was
 * toggled away from its starting state; one that names lines no longer in the split is ignored,
 * so a pick can never land on another line when the text changes underneath it.
 */
export function effectiveExcluded(
  pieces: Piece[],
  flipped: ReadonlySet<string>,
): ReadonlySet<string> {
  const out = new Set(defaultExcluded(pieces));
  for (const key of pickableKeys(pieces)) {
    if (flipped.has(key) && !out.delete(key)) out.add(key);
  }
  return out;
}

/** Whether no pick differs from where the boxes start: that is "Keep both changes". */
export const atDefaults = (pieces: Piece[], flipped: ReadonlySet<string>): boolean =>
  pickableKeys(pieces).every((k) => !flipped.has(k));

export function toggled(flipped: ReadonlySet<string>, key: string): ReadonlySet<string> {
  const next = new Set(flipped);
  if (!next.delete(key)) next.add(key);
  return next;
}

/** The unchanged lines, and for each change the sides left in: this computer's first. */
export function pickedBody(pieces: Piece[], excluded: ReadonlySet<string>): string {
  const lines = pieces.flatMap((p) =>
    'same' in p
      ? [p.same]
      : [
          ...(excluded.has(p.change.keys.mine) ? [] : p.change.mine),
          ...(excluded.has(p.change.keys.theirs) ? [] : p.change.theirs),
        ],
  );
  return lines.join('\n');
}
