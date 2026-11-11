import type { Dispatch, RefObject, SetStateAction } from 'react';
import { extractTags } from '@cache/core';
import { useRegisterEditor } from '../conflict/editorBus';
import { rowLink, type RowLink } from '../../lib/linkPrivacy';
import { useOpenRowWatch } from '../sync/useOpenRowWatch';
import type { SaverEntry } from './saverRegistry';
import { splitNote } from './noteText';
import type { BodyEditor } from './useBodyEditor';
import { paintWikilinks } from './wikiHighlight';

interface Parts {
  id: string;
  title: RefObject<HTMLElement>;
  root: RefObject<HTMLElement>;
  editor: BodyEditor;
  entry: SaverEntry;
  read: () => string;
  flush: () => Promise<void>;
  close: () => void;
  setTags: Dispatch<SetStateAction<string[]>>;
  setLink: Dispatch<SetStateAction<RowLink | null>>;
}

/**
 * Lets the conflict sheet put a resolved text into this open note: title and body replaced
 * without a save of their own, the caret back at the end of its line. The same replacement
 * brings in the server's text when nothing is typed here; the result says (true) that another
 * device changed the note while typing goes on.
 */
export function useSheetEditor(p: Parts): boolean {
  const replace = (text: string) => {
    const at = p.editor.caret();
    const { title, rest } = splitNote(text);
    if (p.title.current) p.title.current.textContent = title;
    p.editor.reset(rest);
    p.setTags(extractTags(text));
    p.setLink(rowLink(text));
    // the rows are in the page after the next paint
    requestAnimationFrame(() => {
      paintWikilinks(p.root.current);
      if (at) p.editor.place(at.row, Infinity);
    });
  };
  useRegisterEditor('notes', p.id, {
    read: p.read,
    flush: p.flush,
    focus: () => p.editor.focus('end'),
    close: p.close,
    rebase: (base) => {
      p.entry.base = base;
    },
    replace,
  });
  const { entry } = p;
  return useOpenRowWatch('notes', p.id, {
    idle: () => !entry.saver.busy() && entry.saver.peek() === null,
    held: () => entry.base,
    read: p.read,
    adopt: (body, base) => {
      entry.base = base;
      replace(body);
    },
  });
}
