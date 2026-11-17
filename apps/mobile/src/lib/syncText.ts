import { savedLabel } from '@cache/core';

/** The web's words for a note whose two versions wait for a choice. */
export const CONFLICT_LINE = 'Edited in two places';

interface Foot {
  conflicted: boolean;
  refused: boolean;
  /** Another device changed the text while typing here went on. */
  elsewhere: boolean;
  /** "Edited just now" and the like. */
  edited: string;
}

/** What the foot of an open note says: a conflict first, then a refusal, then a change from elsewhere. */
export const footLabel = ({ conflicted, refused, elsewhere, edited }: Foot): string =>
  conflicted ? CONFLICT_LINE : savedLabel(refused, edited, elsewhere);
