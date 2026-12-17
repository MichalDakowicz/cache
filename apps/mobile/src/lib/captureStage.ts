import { findImageTokens, joinNote, type CaptureDraft } from '@cache/core';

/** Pictures picked into a note that is not saved yet, by the id their line already carries. */
export interface Staged<T> {
  add: (id: string, file: T) => void;
  has: (id: string) => boolean;
  /** The pictures the text still holds, in text order; they leave the staging. The rest are returned too and gone. */
  claim: (text: string) => { ids: string[]; files: T[]; dropped: Map<string, T> };
  /** Puts claimed pictures back: their note could not be saved. */
  restore: (ids: string[], files: T[]) => void;
}

export function createStaged<T>(): Staged<T> {
  let files = new Map<string, T>();
  return {
    add: (id, file) => void files.set(id, file),
    has: (id) => files.has(id),
    claim: (text) => {
      const ids = [...new Set(findImageTokens(text).map((t) => t.id))].filter((id) =>
        files.has(id),
      );
      const mine = ids.map((id) => files.get(id)!);
      const dropped = new Map(files);
      ids.forEach((id) => dropped.delete(id));
      files = new Map();
      return { ids, files: mine, dropped };
    },
    restore: (ids, back) => ids.forEach((id, i) => files.set(id, back[i]!)),
  };
}

/** Going to the background saves what is in the bar, unless the owner is only in the gallery or camera. */
export const finishesOnFlush = (blank: boolean, picking: boolean): boolean => !blank && !picking;

/** What the capture bar keeps for a kill: its text with the picture lines, or nothing when it is blank. */
export function draftToKeep(
  title: string,
  body: string,
  pinned: boolean,
  id: string,
  docToken?: string,
): CaptureDraft | null {
  if (!joinNote(title, body).trim()) return null;
  return { title, body, pinned, id, ...(docToken ? { docToken } : {}) };
}

/**
 * The id a capture starts with: the one its stored draft chose (its pictures' files are kept under
 * it), the one a save that may not have landed used (a retry lands on the same row), else `fresh`.
 */
export const captureIdOf = (stored: CaptureDraft | null, fresh: string): string =>
  stored?.noteId ?? stored?.id ?? fresh;

/** Picture lines of a restored draft whose files did not survive: they are taken out of the text. */
export function lostLines(body: string, restored: ReadonlySet<string>): string[] {
  return findImageTokens(body)
    .map((t) => t.id)
    .filter((id) => !restored.has(id));
}
