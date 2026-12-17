import { whenOpen } from './pickGuard';
import { addImages, type ImageParent } from './addImages';
import type { PickedImage } from './types';

/**
 * Adds what the picker returned once Cache is open: right away, or after the unlock when the lock
 * fell while the gallery or camera was open. `done` gets the new ids, in order.
 */
export function addPicked(
  picked: readonly PickedImage[],
  parent: ImageParent,
  done: (ids: string[]) => void,
): void {
  if (!picked.length) return;
  whenOpen(
    () => void addImages(picked, parent).then(done, () => undefined),
    picked.map((p) => p.uri),
  );
}
