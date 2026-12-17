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
  /** The note's text as it is now, typed but unsaved included. */
  read: () => string;
  /** Changes the saved note as it is when the change runs, open or not (so Undo works after leaving). */
  write: (change: (body: string) => string) => Promise<void>;
  say: (text: string, options: { undo: () => void }) => void;
  fail: (error: unknown) => void;
}

/** What the ⋯ sheet and the viewer do to the image lines of one note. */
export function imageEdits({ read, write, say, fail }: EditHost) {
  const run = (change: (body: string) => string) => write(change).catch(fail);
  return {
    place: (id: string, to: ImagePlace) =>
      run((body) =>
        to === 'text' ? moveToTextTop(body, id, 'note') : setImagePlace(body, id, to),
      ),
    caption: (id: string, text: string) => run((body) => setImageCaption(body, id, text)),
    /** False when the image is not in the note any more. */
    remove(id: string): boolean {
      const key = id.toLowerCase();
      const token = findImageTokens(read()).find((t) => t.id === key);
      if (!token) return false;
      void run((body) => removeImage(body, id));
      say('Image removed', { undo: () => void run((body) => restoreImage(body, token)) });
      return true;
    },
  };
}
