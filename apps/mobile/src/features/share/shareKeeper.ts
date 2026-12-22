import type { PendingImage } from '@cache/core';
import type { ShareDraftStored } from '../../lib/shareDraft';
import type { Refusal } from './shareIntake';

export interface DraftSlot {
  read: () => ShareDraftStored | null;
  write: (draft: ShareDraftStored) => void;
}

/** One note-to-be: its text, and the pictures kept for it so far. */
export interface Card {
  id: string;
  text: string;
  typed: boolean;
  pictures: PendingImage[];
  pending: number;
  refused: Refusal | null;
  queue: Promise<void>;
  /** Holds only what the window was started with, which Android can deliver again. */
  fromLaunch: boolean;
}

export const newCard = (id: string): Card => ({
  id,
  text: '',
  typed: false,
  pictures: [],
  pending: 0,
  refused: null,
  queue: Promise.resolve(),
  fromLaunch: false,
});

/** What is stored of the card, under the share window the last share came through. */
export function createShareKeeper(draft: DraftSlot) {
  let shareWindow: string | null = null;
  return {
    /** Null until a share arrived or a stored card was read. */
    window: () => shareWindow,
    came: (token: string) => void (shareWindow = token),
    read() {
      const stored = draft.read();
      if (stored) shareWindow = stored.window;
      return stored?.card ?? null;
    },
    keep(card: Card) {
      // a launch share still being copied is left for Android to deliver again, pictures and all
      if (!shareWindow || (card.pending && !card.typed && card.fromLaunch)) return;
      // shortcut: pictures not copied yet when the process dies are lost once anything was typed
      const { id, text, typed, pictures } = card;
      draft.write({ window: shareWindow, card: { id, text, typed, pictures } });
    },
    /** The card was saved, cancelled or closed: it must never come back. */
    over() {
      if (shareWindow) draft.write({ window: shareWindow, card: null });
    },
    /** A share behind the lock is not written, but what it replaces must not come back either. */
    replaced() {
      const kept = draft.read()?.card;
      if (shareWindow) draft.write({ window: shareWindow, card: kept?.typed ? kept : null });
    },
  };
}
