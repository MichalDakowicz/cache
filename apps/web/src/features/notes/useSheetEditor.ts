import type { Dispatch, RefObject, SetStateAction } from 'react';
import { extractTags } from '@cache/core';
import { useRegisterEditor } from '../conflict/editorBus';
import { rowLink, type RowLink } from '../../lib/linkPrivacy';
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
 * without a save of their own, the caret back at the end of its line.
 */
export function useSheetEditor(p: Parts): void {
  useRegisterEditor('notes', p.id, {
    read: p.read,
    flush: p.flush,
    focus: () => p.editor.focus('end'),
    close: p.close,
    rebase: (base) => {
      p.entry.base = base;
    },
    replace: (text) => {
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
    },
  });
}
