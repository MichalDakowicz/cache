import type { Spot } from '@cache/core';
import { addPicked } from '../images/addPicked';
import { whenOpen } from '../images/pickGuard';
import type { Anchor, PickDestination } from '../images/pickDestination';
import type { PickedImage } from '../images/types';
import { sessionGuard } from '../sync/syncInstance';
import { addToDoc } from '../docs/docPicks';
import { editBody } from './editBody';
import { addTextLines, textLine } from './noteFrame';
import { failKind, toastSaveFailure } from './saveToast';

/** The editor of an open note, for pictures that arrive while it is open. */
export interface PickTarget {
  insert: (lines: string[], at: Spot | null) => void;
  spotAt: (anchor: Anchor | null) => Spot | null;
}

/** Where lines go: a row by id or by position, the end (null), or what says so when they go in. */
export type LateAt = Spot | Anchor | null | (() => Spot | Anchor | null);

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
 * they were stored keeps them until the unlock): at `at` in its editor when it is open, else in
 * its saved text, after the row of an `Anchor` or at the end.
 * A function is asked then, not before. Nothing goes in after a sign-out.
 */
export function commitLines(id: string, lines: string[], where: LateAt): void {
  if (!lines.length) return;
  const live = sessionGuard();
  whenOpen(() => {
    if (!live()) return;
    const at = typeof where === 'function' ? where() : where;
    const target = open.get(id);
    if (target) return target.insert(lines, at && 'row' in at ? target.spotAt(at) : at);
    const anchor = at && 'row' in at ? at : null;
    void editBody(id, (body) => addTextLines(body, lines, anchor)).catch((e: unknown) =>
      toastSaveFailure(failKind(e)),
    );
  });
}

/** Pictures stored as images of note `id`, their lines put in by `commitLines`. */
export const addToNote = (picked: PickedImage[], id: string, at: LateAt): void =>
  addPicked(picked, { kind: 'note', id }, (ids) => commitLines(id, ids.map(textLine), at));

/** The capture bar, for pictures that come back to it after a kill. */
export interface RecoveryBar {
  /** The capture the bar holds now. */
  id: () => string;
  /** Whether the finished capture `id` became a note. */
  saved: (id: string) => Promise<boolean>;
  stage: (picked: PickedImage[], at: Anchor | null) => void;
}

/**
 * Pictures the picker handed back after Android killed the app: to the destination kept when the
 * picker opened, never to whichever editor is up now. A capture's go to the bar while it holds that
 * capture, to its note once it was saved, and otherwise to the bar too: a blank capture is never
 * kept, so after the kill its id is gone and no note will ever have it.
 */
export async function routeRecovered(
  picked: PickedImage[],
  to: PickDestination | null,
  bar: RecoveryBar,
): Promise<void> {
  if (!picked.length) return;
  if (to?.kind === 'note') return addToNote(picked, to.id, to.at);
  if (to?.kind === 'doc') return addToDoc(picked, to.id, to.at?.row ?? null);
  if (!to || to.id === bar.id()) return bar.stage(picked, to?.at ?? null);
  // the bar's rows are not the saved note's (its first line may be the title): to the end
  if (await bar.saved(to.id)) return addToNote(picked, to.id, null);
  bar.stage(picked, null);
}
