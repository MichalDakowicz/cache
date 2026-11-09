import { useEffect, useLayoutEffect } from 'react';
import { clearResume, saveResume, type Resume } from './resume';
import type { BodyEditor } from './useBodyEditor';

const SAVE_DELAY = 300;

/**
 * Remembers the open note, its scroll and caret in localStorage, and puts them back when the
 * sheet is reopened from a stored position. Closing the sheet forgets the position.
 */
export function useSheetResume(
  id: string,
  body: React.RefObject<HTMLElement>,
  editor: BodyEditor,
  closing: boolean,
  restore: Resume | null,
) {
  useLayoutEffect(() => {
    if (!restore) return;
    editor.place(restore.row, restore.offset);
    if (body.current) body.current.scrollTop = restore.scroll;
    // runs once, when the sheet mounts
  }, []);

  const { caret } = editor;
  useEffect(() => {
    if (closing) {
      clearResume();
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const save = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const at = caret() ?? { row: 0, offset: 0 };
        saveResume({ id, scroll: body.current?.scrollTop ?? 0, ...at });
      }, SAVE_DELAY);
    };
    save();
    const el = body.current;
    el?.addEventListener('scroll', save);
    document.addEventListener('selectionchange', save);
    return () => {
      clearTimeout(timer);
      el?.removeEventListener('scroll', save);
      document.removeEventListener('selectionchange', save);
    };
  }, [id, closing, body, caret]);
}
