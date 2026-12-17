import { joinNote } from '../noteView/noteText';

export interface CaptureDraft {
  title: string;
  body: string;
  pinned: boolean;
  /** The id the note was given when saving began: a kill before the draft was cleared must not save it twice. */
  noteId?: string;
  /** The id the capture chose when it opened: its pictures' files are kept under it, so a restart keeps it. */
  id?: string;
  /** The new-doc token "Start a doc" handed the text to: a retry after a kill takes the same doc. */
  docToken?: string;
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

/**
 * What to do with a draft found at start. One that carries the id of a note: if that note is in
 * the copy the save did land (drop the draft), else the save never did (put the text back).
 */
export function resumeCapture(kept: CaptureDraft, noteExists: boolean): 'drop' | 'restore' {
  return kept.noteId !== undefined && noteExists ? 'drop' : 'restore';
}
