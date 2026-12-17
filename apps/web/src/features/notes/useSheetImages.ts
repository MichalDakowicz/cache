import { useRef, type RefObject } from 'react';
import { joinImages, splitImages } from '@cache/core';
import { addImages } from '../images/addImages';
import { pickImages } from '../images/pickImages';
import { useImageOps } from '../images/useImageOps';
import { editBody } from './editBody';
import { imageInput } from './imageInput';
import type { Spot } from './imageRows';
import type { SaverEntry } from './saverRegistry';
import { failKind, toastSaveFailure } from './saveToast';
import type { BodyEditor } from './useBodyEditor';
import { textLine, type useNoteImages } from './useNoteImages';

interface Parts {
  id: string;
  start: string;
  images: ReturnType<typeof useNoteImages>;
  editor: BodyEditor;
  title: RefObject<HTMLElement>;
  root: RefObject<HTMLElement>;
  entry: SaverEntry;
}

/** The open note's images, and its whole body: title, text and image lines. */
export function useSheetImages(p: Parts) {
  const last = useRef(p.start);
  const parts = useRef(p);
  parts.current = p;

  /** Once the sheet is gone (an Undo, a slow paste) the body is the last one it had. */
  const read = () => {
    const { title, images, editor, entry } = parts.current;
    if (!title.current) return entry.saver.peek() ?? last.current;
    last.current = images.compose(title.current.innerText ?? '', editor.read());
    return last.current;
  };

  const write = (body: string) => {
    const { images, editor, title } = parts.current;
    images.show(body, editor, {
      title: () => title.current?.innerText ?? '',
      setTitle: (text) => {
        if (title.current) title.current.textContent = text;
      },
    });
  };

  /** Once the sheet is gone (an Undo, a slow paste) the change goes to the note as it is by then. */
  const change = (edit: (body: string) => string) => {
    const { id, root } = parts.current;
    if (root.current) return write(edit(read()));
    void editBody('notes', id, edit).catch((e: unknown) => toastSaveFailure(failKind(e)));
  };

  const add = async (files: File[], at: Spot | null) => {
    const { id, root, editor } = parts.current;
    const lines = (await addImages(files, { kind: 'note', id })).map(textLine);
    if (!lines.length) return;
    if (root.current) return editor.insertImages(lines, at);
    change((body) => {
      const { head, text, attach } = splitImages(body);
      return joinImages({ head, text: [text, ...lines].filter(Boolean).join('\n'), attach });
    });
  };

  const { ops, viewer } = useImageOps({
    kind: 'note',
    read,
    write,
    change,
    focusText: () => parts.current.editor.focus('end'),
  });

  return {
    read,
    ops,
    viewer,
    handlers: imageInput((files, point) => void add(files, parts.current.editor.spot(point))),
    pick: () => {
      // where the caret was before the file dialog took the focus
      const at = parts.current.editor.spot();
      void pickImages().then((files) => add(files, at));
    },
  };
}
