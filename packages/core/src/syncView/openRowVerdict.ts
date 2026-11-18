import { compareInstants } from '../sync/instant';
import type { Base } from '../sync/localWrites';

export interface OpenRowFacts {
  /** The server's version of the open note or doc, whatever is queued on top of it. */
  snapshot: { updatedAt: string; body: string; editedBy: string | null } | null;
  /** The row has edits queued on this device that the server does not have yet. */
  pending: boolean;
  /** Nothing typed here is waiting to be saved or being saved. */
  idle: boolean;
  /** The text the editor shows now. */
  text: string;
  /** The server version the editor's saves are judged against. */
  held: Base | null;
  /** This device's id, to tell its own saves from another device's. */
  deviceId: string | null;
}

/**
 * What an open note or doc does about the server's version: `adopt` it (nothing typed here, so the
 * text just swaps in; this also takes the result of this device's own save that was merged),
 * `hint` that another device changed it while typing goes on, `settled` when the editor already
 * shows or is judged against that version (a hint no longer applies), or `none`. A version older
 * than the one the editor holds never counts, so a read that lags cannot bring old text back, and
 * a change that left the text alone (pin, tint, archive) is nothing to tell the person about.
 */
export function openRowVerdict(f: OpenRowFacts): 'adopt' | 'hint' | 'settled' | 'none' {
  const s = f.snapshot;
  if (!s) return 'none';
  if (s.body === f.text) return 'settled';
  if (f.held) {
    const order = compareInstants(s.updatedAt, f.held.updatedAt);
    if (order < 0) return 'none';
    if (order === 0) return 'settled';
    if (s.body === f.held.body) return 'none';
  }
  if (f.idle && !f.pending) return 'adopt';
  const own = s.editedBy !== null && s.editedBy === f.deviceId;
  return own ? 'none' : 'hint';
}

/** The row the caret was on, kept inside the new text. */
export const clampRow = (row: number, count: number): number =>
  Math.max(0, Math.min(row, count - 1));
