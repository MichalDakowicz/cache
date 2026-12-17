import { useEffect, type RefObject } from 'react';
import { randomUuid, resumeCapture, type CaptureDraft } from '@cache/core';
import { clearCaptureDraft, readCaptureDraft } from '../sync/drafts';
import { readRow } from '../sync/writes';

interface Resume {
  /** What the capture bar held when the app was last killed. */
  stored: CaptureDraft | null;
  /** The id of the note the bar is writing. */
  noteId: RefObject<string>;
  /** Brings back the pictures of a draft's text; gives the ones whose files are gone. */
  revive: (body: string) => Promise<string[]>;
  lost: (ids: string[]) => void;
  putBack: (text: CaptureDraft) => void;
}

/** After a start: the pictures of a stored capture, and its text unless it already became a note. */
export function useResumeCapture({ stored, noteId, revive, lost, putBack }: Resume): void {
  // pictures of a draft that outlived the app: shown again, or handed over when their note exists
  useEffect(() => {
    // a note that cannot be looked up now keeps its pictures for the next start
    void revive(stored?.body ?? '')
      .then((ids) => ids.length && lost(ids))
      .catch(() => undefined);
  }, []);

  // a draft saved under a note id: if that note is in the copy the text is already a note
  useEffect(() => {
    if (!stored || stored.noteId === undefined) return;
    const savedId = stored.noteId;
    const text = { title: stored.title, body: stored.body, pinned: stored.pinned };
    let live = true;
    void readRow('notes', savedId)
      .then(
        (row) => row !== null,
        () => false,
      )
      .then((exists) => {
        if (!live) return;
        // a retry lands on the same row; a note that did land leaves the bar a new id
        if (resumeCapture(stored, exists) === 'restore') return putBack(text);
        if (noteId.current === savedId) noteId.current = randomUuid();
        // typing since has already replaced the stored draft: that one stays
        if (readCaptureDraft()?.noteId === savedId) clearCaptureDraft();
      });
    return () => {
      live = false;
    };
  }, [stored, putBack]);
}
