import { savedLabel } from '@cache/core';

interface Foot {
  refused: boolean;
  /** Another device changed the text while typing here went on. */
  elsewhere: boolean;
  /** "Edited just now" and the like. */
  edited: string;
}

/** What the foot of an open note says: a refusal first, then a change from another device. */
export const footLabel = ({ refused, elsewhere, edited }: Foot): string =>
  savedLabel(refused, edited, elsewhere);
