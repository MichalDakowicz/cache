import { useEffect, useRef, type KeyboardEvent } from 'react';
import { joinImages, parseImageLine, serializeImageToken, splitImages } from '@cache/core';
import { addImages, refused } from '../images/addImages';
import { pickImages } from '../images/pickImages';
import { useImageOps } from '../images/useImageOps';
import { editBody } from '../notes/editBody';
import { imageInput } from '../notes/imageInput';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { insertImageLines } from './docImageInsert';
import { refind } from './docRefind';
import type { Spot } from './docSpan';
import type { DocEditor } from './docEditorTypes';

const textLine = (id: string) => serializeImageToken({ id, place: 'text', caption: '' });

/** The open doc's images: their menu and viewer, adding them, and the keys on one in the text. */
export function useDocImages(
  editor: DocEditor,
  doc: {
    parent: () => Promise<string>;
    id: () => string | null;
    /** Takes back a doc made only for pictures that were then not stored, if nothing is in it. */
    discard: () => Promise<void>;
  },
) {
  const latest = useRef(editor);
  latest.current = editor;
  /** Ids added just now: their figures grow into place. */
  const fresh = useRef(new Set<string>());
  useEffect(() => fresh.current.clear());

  /** The editor has left the page: its text must not be written from here any more. */
  const gone = () => !latest.current.prose.current;
  const late = (id: string, edit: (body: string) => string) =>
    void editBody('docs', id, edit).catch((e: unknown) => toastSaveFailure(failKind(e)));

  const { ops, viewer } = useImageOps({
    kind: 'doc',
    read: () => latest.current.read(),
    write: (body) => latest.current.swap(body),
    change: (edit) => {
      const id = doc.id();
      // images exist, so the doc does
      if (gone() && id) late(id, edit);
      else latest.current.swap(edit(latest.current.read()));
    },
    focusText: () => {
      const { active, lines, activate, focusEnd } = latest.current;
      if (active < 0) focusEnd();
      else activate(active, lines[active]?.length ?? 0);
    },
  });

  /** `before` is the lines `at` was taken among: they may change while the pictures are made. */
  const add = async (files: File[], at: Spot | null, before = latest.current.lines) => {
    const usable = files.filter((file) => !refused(file));
    if (!usable.length) return;
    // a new doc is only created once there is a picture to put in it
    const made = !doc.id();
    let id = doc.id();
    try {
      const ids = await addImages(usable, async () => {
        id = await doc.parent();
        return { kind: 'doc', id };
      });
      if (!ids.length) {
        if (made && id) await doc.discard();
        return;
      }
      const added = ids.map(textLine);
      const where = (now: string[]) => at && refind(before, now, at);
      if (gone()) {
        return late(id!, (body) => {
          const { head, text, attach } = splitImages(body);
          const now = text.split('\n');
          const next = insertImageLines(now, where(now), added).lines.join('\n');
          return joinImages({ head, text: next, attach });
        });
      }
      ids.forEach((x) => fresh.current.add(x));
      latest.current.insert(added, where(latest.current.lines));
    } catch (e) {
      toastSaveFailure(failKind(e));
    }
  };

  const onKey = (e: KeyboardEvent, row: number) => {
    // not the caption's keys
    if (!(e.target as Element).classList.contains('img')) return;
    const { lines, activate, focusEnd, undo } = latest.current;
    const key = e.key.toLowerCase();
    const token = parseImageLine(lines[row] ?? '');
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (key === 'z' || key === 'y')) {
      undo(key === 'y' || e.shiftKey);
    } else if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    else if (key === 'backspace' && token) ops.remove(token.id);
    else if ((key === 'arrowup' || key === 'arrowleft') && row > 0) {
      activate(row - 1, lines[row - 1]?.length ?? 0);
    } else if (key === 'arrowdown' || key === 'arrowright') {
      if (row < lines.length - 1) activate(row + 1, 0);
      else focusEnd();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };

  return {
    viewer,
    /** What the image lines of the editor need. */
    rows: { ops, fresh: fresh.current, onKey },
    handlers: imageInput((files, point) => void add(files, latest.current.spot(point))),
    pick: () => {
      // where the caret was before the file dialog took the focus
      const at = latest.current.spot();
      const before = latest.current.lines;
      void pickImages().then((files) => add(files, at, before));
    },
  };
}

export type DocImageRows = ReturnType<typeof useDocImages>['rows'];
