import { keyValue } from '../../native/storage';

/** A caret by row position and character, which outlives the editor it was read in. */
export interface Anchor {
  row: number;
  offset: number;
}

/** Where pictures from the gallery or camera go: a saved note or doc, or the capture bar's note-to-be. */
export interface PickDestination {
  kind: 'note' | 'doc' | 'capture';
  id: string;
  at: Anchor | null;
}

const KEY = 'pick-destination';

const isAnchor = (a: unknown): a is Anchor =>
  typeof a === 'object' &&
  a !== null &&
  typeof (a as Anchor).row === 'number' &&
  typeof (a as Anchor).offset === 'number';

/** Kept before the picker opens: Android may kill the app while it is up. */
export function rememberPick(to: PickDestination): void {
  try {
    keyValue.setItem(KEY, JSON.stringify(to));
  } catch {
    // the pick still lands where it was asked for when the app lives on
  }
}

/** The pick came back to the screen that asked for it: nothing is left to recover. */
export function forgetPick(): void {
  try {
    keyValue.removeItem(KEY);
  } catch {
    // nothing kept
  }
}

/** Whether a pick was open when the app last went away and has not come back yet. */
export function hasKeptPick(): boolean {
  try {
    return keyValue.getItem(KEY) != null;
  } catch {
    return false;
  }
}

/** The destination of a pick that came back after the app was killed; read once. */
export function takePickDestination(): PickDestination | null {
  try {
    const raw = keyValue.getItem(KEY);
    forgetPick();
    if (!raw) return null;
    const d = JSON.parse(raw) as Partial<PickDestination>;
    if ((d.kind !== 'note' && d.kind !== 'doc' && d.kind !== 'capture') || typeof d.id !== 'string')
      return null;
    return { kind: d.kind, id: d.id, at: isAnchor(d.at) ? d.at : null };
  } catch {
    return null;
  }
}
