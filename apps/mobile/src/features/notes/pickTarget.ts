import type { Spot } from '@cache/core';
import { addPicked } from '../images/addPicked';
import { whenOpen } from '../images/pickGuard';
import type { Anchor, PickDestination } from '../images/pickDestination';
import type { PickedImage } from '../images/types';
import { sessionGuard } from '../sync/syncInstance';
import { editBody } from './editBody';
import { addTextLines, textLine } from './noteFrame';
import { failKind, toastSaveFailure } from './saveToast';

/** The editor of an open note, for pictures that arrive while it is open. */
export interface PickTarget {
  insert: (lines: string[], at: Spot | null) => void;
  spotAt: (anchor: Anchor | null) => Spot | null;
}

const open = new Map<string, PickTarget>();

/** The open note `id` takes late pictures; returns what ends that. */
export function setPickTarget(id: string, target: PickTarget): () => void {
  open.set(id, target);
  return () => {
    if (open.get(id) === target) open.delete(id);
  };
}

/**
 * The lines of pictures stored for note `id` go in once Cache is open (a lock that fell while
 * they were stored keeps them until the unlock): at `at` in its editor when it is open, else at
 * the end of its saved text. Nothing goes in after a sign-out.
 */
export function commitLines(id: string, lines: string[], at: Spot | Anchor | null): void {
  if (!lines.length) return;
  const live = sessionGuard();
  whenOpen(() => {
    if (!live()) return;
    const target = open.get(id);
    if (target) return target.insert(lines, at && 'row' in at ? target.spotAt(at) : at);
    void editBody(id, (body) => addTextLines(body, lines)).catch((e: unknown) =>
      toastSaveFailure(failKind(e)),
    );
  });
}

/** Pictures stored as images of note `id`, their lines put in by `commitLines`. */
export const addToNote = (picked: PickedImage[], id: string, at: Spot | Anchor | null): void =>
  addPicked(picked, { kind: 'note', id }, (ids) => commitLines(id, ids.map(textLine), at));

/**
 * Pictures the picker handed back after Android killed the app: to the destination kept when the
 * picker opened, never to whichever editor is up now. `toCapture` takes them when the capture they
 * were picked for is the bar's (or no destination was kept); otherwise they go to that note.
 */
export function routeRecovered(
  picked: PickedImage[],
  to: PickDestination | null,
  toCapture: (picked: PickedImage[], to: PickDestination | null) => boolean,
): void {
  if (!picked.length) return;
  if ((!to || to.kind === 'capture') && toCapture(picked, to)) return;
  if (to) addToNote(picked, to.id, to.at);
}
