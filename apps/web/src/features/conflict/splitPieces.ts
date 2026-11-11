import { diffLines } from '@cache/core';

/** Consecutive changed lines: this computer's and the other device's, paired by position. */
export interface Change {
  id: number;
  mine: string[];
  theirs: string[];
}

export type Piece = { same: string } | { change: Change };

/**
 * The text as unchanged lines and changes. In a changed block the lines both sides have a
 * counterpart for form one change; the lines one side has extra are a one-sided change of
 * their own, so an addition can be taken or left without touching the rest.
 */
export function splitPieces(mine: string, theirs: string): Piece[] {
  const out: Piece[] = [];
  let id = 0;
  let run: { mine: string[]; theirs: string[] } | null = null;
  const close = () => {
    if (!run) return;
    const paired = Math.min(run.mine.length, run.theirs.length);
    if (paired > 0) {
      out.push({
        change: { id: id++, mine: run.mine.slice(0, paired), theirs: run.theirs.slice(0, paired) },
      });
    }
    if (run.mine.length > paired || run.theirs.length > paired) {
      out.push({
        change: { id: id++, mine: run.mine.slice(paired), theirs: run.theirs.slice(paired) },
      });
    }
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

export type Side = 'mine' | 'theirs';

/** What names one side of one change in the set of picks left out. */
export const sideKey = (side: Side, id: number): string => `${side === 'mine' ? 'm' : 't'}${id}`;

/** Every side that can be picked: a side with no lines in its change has nothing to pick. */
export function pickableKeys(pieces: Piece[]): string[] {
  return pieces.flatMap((p) =>
    'change' in p
      ? [
          ...(p.change.mine.length ? [sideKey('mine', p.change.id)] : []),
          ...(p.change.theirs.length ? [sideKey('theirs', p.change.id)] : []),
        ]
      : [],
  );
}

/** Whether every side of every change is in: that is "Keep both changes". */
export const allIncluded = (pieces: Piece[], excluded: ReadonlySet<string>): boolean =>
  pickableKeys(pieces).every((k) => !excluded.has(k));

export function toggled(excluded: ReadonlySet<string>, key: string): ReadonlySet<string> {
  const next = new Set(excluded);
  if (!next.delete(key)) next.add(key);
  return next;
}

/** The unchanged lines, and for each change the sides left in: this computer's first. */
export function pickedBody(pieces: Piece[], excluded: ReadonlySet<string>): string {
  const lines = pieces.flatMap((p) =>
    'same' in p
      ? [p.same]
      : [
          ...(excluded.has(sideKey('mine', p.change.id)) ? [] : p.change.mine),
          ...(excluded.has(sideKey('theirs', p.change.id)) ? [] : p.change.theirs),
        ],
  );
  return lines.join('\n');
}
