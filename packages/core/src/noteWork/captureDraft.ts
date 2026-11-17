import { joinNote } from '../noteView/noteText';

export interface CaptureDraft {
  title: string;
  body: string;
  pinned: boolean;
}

const blank = (d: CaptureDraft) => !joinNote(d.title, d.body).trim();

/**
 * Puts a draft whose save failed back into the bar. If the user has already started typing
 * something new, the lost text goes above it instead of replacing it.
 */
export function restoreDraft(current: CaptureDraft, lost: CaptureDraft): CaptureDraft {
  if (blank(current)) return lost;
  return {
    title: lost.title,
    body: [lost.body, joinNote(current.title, current.body)].filter(Boolean).join('\n'),
    pinned: lost.pinned || current.pinned,
  };
}
