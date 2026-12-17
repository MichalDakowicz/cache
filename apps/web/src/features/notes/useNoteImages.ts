import { useCallback, useReducer, useRef, useState } from 'react';
import {
  findImageTokens,
  isImageLine,
  joinImages,
  joinNote,
  parseImageLine,
  serializeImageToken,
  splitImages,
  splitNote,
} from '@cache/core';
import type { BodyEditor } from './useBodyEditor';

export const textLine = (id: string): string =>
  serializeImageToken({ id, place: 'text', caption: '' });

const tokens = (lines: string[]) => lines.map((l) => parseImageLine(l)!);

interface Host {
  title: () => string;
  setTitle: (title: string) => void;
}

/**
 * The parts of a note body: header and attachment lines are kept here and drawn outside the
 * editor, which only ever sees the text. `read` and `write` deal in the whole body.
 */
export function useNoteImages(start: string) {
  const [first] = useState(() => splitImages(start));
  const frame = useRef({ head: first.head, attach: first.attach });
  const [, redraw] = useReducer((n: number) => n + 1, 0);

  /** The whole body from the title and the editor's text. */
  const compose = useCallback((title: string, text: string) => {
    // an image line is never read as a title, so it needs no blank line above it
    const bare = !title.trim() && isImageLine(text.split('\n')[0] ?? '');
    return joinImages({ ...frame.current, text: bare ? text : joinNote(title, text) });
  }, []);
  /** Keeps the outer lines of a whole body and gives back its title and the editor's text. */
  const take = useCallback((body: string) => {
    const { head, text, attach } = splitImages(body);
    frame.current = { head, attach };
    redraw();
    return splitNote(text);
  }, []);

  /** A changed whole body goes into the title and editor; focus lost with an image goes to text. */
  const show = (body: string, editor: BodyEditor, host: Host) => {
    const kept = new Set(findImageTokens(body).map((t) => t.id));
    const gone = (line: string) => {
      const token = parseImageLine(line);
      return !!token && !kept.has(token.id);
    };
    const row = editor.rows.findIndex((r) => gone(r.text));
    const outer = frame.current.head.some(gone) ? 'start' : null;
    const end = frame.current.attach.some(gone) ? 'end' : null;
    const { title, rest } = take(body);
    if (title !== host.title().trim()) host.setTitle(title);
    editor.write(rest);
    if (row < 0 && !outer && !end) return;
    // after the menu or the viewer has given focus back
    requestAnimationFrame(() => {
      const now = document.activeElement;
      if (now && now !== document.body && !now.closest('.ctx')) return;
      if (row < 0) editor.focus(outer ?? 'end');
      else if (row > 0) editor.place(row - 1, Infinity);
      else editor.place(0, 0);
    });
  };

  return {
    head: tokens(frame.current.head),
    attach: tokens(frame.current.attach),
    compose,
    take,
    show,
    clear: () => void take(''),
  };
}
