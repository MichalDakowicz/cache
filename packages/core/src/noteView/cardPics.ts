import { findImageTokens } from '../images/tokens';

/** The pictures a note or doc card shows. */
export interface CardPics {
  /** Header image ids, all of them: the card shows two and counts the rest. */
  pics: string[];
  /** Shown when there is no header image. */
  firstTextPic: string | null;
  attachCount: number;
}

export function cardPics(body: string): CardPics {
  const tokens = findImageTokens(body);
  return {
    pics: tokens.filter((t) => t.place === 'header').map((t) => t.id),
    firstTextPic: tokens.find((t) => t.place === 'text')?.id ?? null,
    attachCount: tokens.filter((t) => t.place === 'attachment').length,
  };
}
