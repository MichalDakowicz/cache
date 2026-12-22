import type { PendingImage } from '@cache/core';

/** The share card as kept (encrypted) while it waits. */
export interface ShareDraftStored {
  /** The share window whose first share is already taken: Android delivering it again is ignored. */
  window: string;
  /** Null once it was saved or cancelled. */
  card: { id: string; text: string; typed: boolean; pictures: PendingImage[] } | null;
}

/** Null for anything this build did not write. */
export function parseShareDraft(raw: string): ShareDraftStored | null {
  try {
    const v = JSON.parse(raw) as ShareDraftStored;
    const c = v?.card;
    const fine =
      typeof v?.window === 'string' &&
      (c === null ||
        (typeof c?.id === 'string' && typeof c.text === 'string' && Array.isArray(c.pictures)));
    return fine ? v : null;
  } catch {
    return null;
  }
}
