import type { PickedImage } from '../images/types';

type Take = (picked: PickedImage[]) => void;
let target: Take | null = null;

/** The open note says it is the one a late picture belongs to; returns what ends it. */
export function setPickTarget(take: Take): () => void {
  target = take;
  return () => {
    if (target === take) target = null;
  };
}

/** A picture the camera handed back after Android had killed the screen: to the open note, else `fallback`. */
export const routePicks = (picked: PickedImage[], fallback: Take): void =>
  (target ?? fallback)(picked);
