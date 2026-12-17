import { toast } from '../../ui/Toast';
import { sessionGuard } from '../sync/syncInstance';
import { whenOpen } from './pickGuard';
import { addImages, NOT_SAVED, type ImageParent } from './addImages';
import type { PickedImage } from './types';

/**
 * Adds what the picker returned once Cache is open: right away, or after the unlock when the lock
 * fell while the gallery or camera was open. `done` gets the new ids, in order. A failure says so,
 * unless the sign-in it began in has ended.
 */
export function addPicked(
  picked: readonly PickedImage[],
  parent: ImageParent,
  done: (ids: string[]) => void,
): void {
  if (!picked.length) return;
  whenOpen(
    () => {
      const live = sessionGuard();
      void addImages(picked, parent).then(done, () => live() && toast(NOT_SAVED));
    },
    picked.map((p) => p.uri),
  );
}
