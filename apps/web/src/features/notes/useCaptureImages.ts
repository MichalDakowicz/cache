import { useCallback, useRef } from 'react';
import { findImageTokens, randomUuid, removeImage } from '@cache/core';
import { addImages, refused } from '../images/addImages';
import { pickImages } from '../images/pickImages';
import { dropPreview, stagePreview } from '../images/previews';
import { useImageOps } from '../images/useImageOps';
import { createRow } from '../sync/writes';
import { editBody } from './editBody';
import { imageInput } from './imageInput';
import type { Spot } from './imageRows';
import { failKind, toastSaveFailure } from './saveToast';
import type { BodyEditor } from './useBodyEditor';
import { textLine, type useNoteImages } from './useNoteImages';

interface Parts {
  title: string;
  setTitle: (title: string) => void;
  editor: BodyEditor;
  images: ReturnType<typeof useNoteImages>;
  openBar: () => void;
}

/**
 * Images of the note being written. It does not exist yet, so picked files wait in memory, shown
 * from the file, and are stored once the note is queued.
 */
export function useCaptureImages(p: Parts) {
  // a removed pick stays for its Undo until the bar is saved or cleared
  const staged = useRef(new Map<string, File>());
  const parts = useRef(p);
  parts.current = p;

  const add = (files: File[], at: Spot | null) => {
    const lines = files
      .filter((file) => !refused(file))
      .map((file) => {
        const id = randomUuid();
        staged.current.set(id, file);
        stagePreview(id, file);
        return textLine(id);
      });
    if (lines.length) parts.current.editor.insertImages(lines, at);
  };

  const { ops, viewer } = useImageOps({
    kind: 'note',
    read: () => parts.current.images.compose(parts.current.title, parts.current.editor.read()),
    write: (body) => {
      const { images, editor, title, setTitle } = parts.current;
      images.show(body, editor, { title: () => title, setTitle });
    },
    focusText: () => parts.current.editor.focus('end'),
  });

  /** Creates the note, then stores its images; a file that cannot be read loses its line. */
  const save = useCallback(async (body: string, patch: Record<string, unknown>) => {
    const id = randomUuid();
    const ids = findImageTokens(body)
      .map((t) => t.id)
      .filter((x) => staged.current.has(x));
    const files = ids.map((x) => staged.current.get(x)!);
    // this save owns its files from here: a bar closed meanwhile must not drop them
    ids.forEach((x) => staged.current.delete(x));
    try {
      await createRow('notes', { body, ...patch }, id);
    } catch (e) {
      // the text goes back into the bar, and so do its pictures
      ids.forEach((x, i) => staged.current.set(x, files[i]!));
      throw e;
    }
    if (!ids.length) return;
    // the note is saved by now: a failure here must not put its text back into the bar
    try {
      const added = await addImages(files, { kind: 'note', id }, ids);
      const lost = ids.filter((x) => !added.includes(x));
      // only the lost lines: the note may have been opened and typed in by now
      if (lost.length) await editBody('notes', id, (now) => lost.reduce(removeImage, now));
    } catch (e) {
      toastSaveFailure(failKind(e));
    } finally {
      ids.forEach(dropPreview);
    }
  }, []);

  /** The bar is closing with `text`: what it no longer holds cannot be brought back. */
  const clear = (text: string) => {
    ops.retire();
    const kept = new Set(findImageTokens(text).map((t) => t.id));
    for (const id of staged.current.keys()) {
      if (kept.has(id)) continue;
      staged.current.delete(id);
      dropPreview(id);
    }
  };
  const latestClear = useRef(clear);
  latestClear.current = clear;

  return {
    ops,
    viewer,
    save,
    clear: useCallback((text: string) => latestClear.current(text), []),
    handlers: imageInput((files, point) => {
      parts.current.openBar();
      add(files, parts.current.editor.spot(point));
    }),
    pick: () => {
      const at = parts.current.editor.spot();
      void pickImages().then((files) => add(files, at));
    },
  };
}
