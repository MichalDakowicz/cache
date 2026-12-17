import {
  findImageTokens,
  moveToTextTop,
  removeImage,
  restoreImage,
  setImageCaption,
  setImagePlace,
  type ImagePlace,
} from '@cache/core';

export interface EditHost {
  /** Where "In the text" puts an image: under a note's title, or at the very top of a doc. */
  kind: 'note' | 'doc';
  /** The text as it is now, typed but unsaved included. */
  read: () => string;
  /** Changes the saved text as it is when the change runs, open or not (so Undo works after leaving). */
  write: (change: (body: string) => string) => Promise<void>;
  say: (text: string, options: { undo: () => void }) => void;
  /** Takes down the toast of an Undo that no longer applies. */
  unsay: (undo: () => void) => void;
  fail: (error: unknown) => void;
}

/** What the ⋯ sheet and the viewer do to the image lines of one note or doc. */
export function imageEdits({ kind, read, write, say, unsay, fail }: EditHost) {
  const run = (change: (body: string) => string) => write(change).catch(fail);
  /** Undos still offered; a retired text takes them all back. */
  const undos = new Set<() => void>();
  return {
    place: (id: string, to: ImagePlace) =>
      run((body) => (to === 'text' ? moveToTextTop(body, id, kind) : setImagePlace(body, id, to))),
    caption: (id: string, text: string) => run((body) => setImageCaption(body, id, text)),
    /** False when the image is not in the note any more. */
    remove(id: string): boolean {
      const key = id.toLowerCase();
      const token = findImageTokens(read()).find((t) => t.id === key);
      if (!token) return false;
      void run((body) => removeImage(body, id));
      const undo = () => {
        if (undos.has(undo)) void run((body) => restoreImage(body, token));
      };
      undos.add(undo);
      say('Image removed', { undo });
      return true;
    },
    /** The text the removal was made in is over (the capture bar was saved or emptied): its Undo goes. */
    retire() {
      undos.forEach(unsay);
      undos.clear();
    },
  };
}
