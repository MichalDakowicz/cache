import { joinNote } from '@cache/core';

export interface Draft {
  title: string;
  body: string;
  pinned: boolean;
}

const blank = (d: Draft) => !joinNote(d.title, d.body).trim();

/**
 * Puts a draft whose save failed back into the bar. If the owner has already started typing
 * something new, the lost text goes above it instead of replacing it.
 */
export function restoreDraft(current: Draft, lost: Draft): Draft {
  if (blank(current)) return lost;
  return {
    title: lost.title,
    body: [lost.body, joinNote(current.title, current.body)].filter(Boolean).join('\n'),
    pinned: lost.pinned || current.pinned,
  };
}
