import { useCallback, useMemo, useReducer, useRef } from 'react';
import { bodyBlocks } from '@cache/core';
import { typed } from '../../lib/rowsEdit';
import { noteTouch } from '../lock/activity';

type Row = bodyBlocks.Row;
type Edit = bodyBlocks.Edit;

export interface RowFocus {
  id: number;
  offset: number;
  /** Changes with every request, so asking for the same row twice still moves the caret. */
  n: number;
}

export interface RowsEditor {
  rows: Row[];
  /** Where the caret must go after the last structural edit. */
  focus: RowFocus | null;
  /** Markdown for what is written now. */
  read: () => string;
  /** Replaces everything with the given markdown, without announcing a change. */
  reset: (markdown: string) => void;
  onText: (id: number, text: string, caret: number) => void;
  onSelection: (id: number, start: number, end: number) => void;
  enter: (id: number) => void;
  /** Backspace at the start of a row; false when the keyboard should do its own thing. */
  backspace: (id: number) => boolean;
  toggle: (id: number) => void;
  checklist: () => void;
  /** Adds a `#` after the last row's text, ready for the tag name. */
  tag: () => void;
  /** Puts the caret at the start of the first row or the end of the last. */
  focusAt: (where: 'start' | 'end') => void;
}

/**
 * The rows of a note body, edited the way the web does it (core's `bodyBlocks`): Enter continues
 * a list, Backspace at the start of an item ends it, `- ` `1. ` `[] ` start items. Every change
 * counts as use of the phone for "Lock after" and tells `onChange` the markdown.
 */
export function useRowsEditor(initial: string, onChange: (markdown: string) => void): RowsEditor {
  const counter = useRef(0);
  const newId = useCallback(() => ++counter.current, []);
  const rows = useRef<Row[] | undefined>(undefined);
  rows.current ??= bodyBlocks.parseRows(initial, newId);
  const focus = useRef<RowFocus | null>(null);
  const caret = useRef(new Map<number, { start: number; end: number }>());
  const [, render] = useReducer((n: number) => n + 1, 0);
  const notify = useRef(onChange);
  notify.current = onChange;

  return useMemo<RowsEditor>(() => {
    const current = () => rows.current ?? [];
    const read = () => bodyBlocks.serializeRows(current());
    const ask = (id: number, offset: number) => {
      focus.current = { id, offset, n: (focus.current?.n ?? 0) + 1 };
    };
    const commit = (edit: Edit) => {
      rows.current = edit.rows;
      if (edit.focus) ask(edit.focus.id, edit.focus.offset);
      render();
      noteTouch();
      notify.current(read());
    };
    return {
      get rows() {
        return current();
      },
      get focus() {
        return focus.current;
      },
      read,
      reset: (markdown) => {
        rows.current = bodyBlocks.parseRows(markdown, newId);
        focus.current = null;
        render();
      },
      onText: (id, text, at) => {
        const edit = typed(current(), id, text, at, newId);
        if (edit.focus || /[\r\n]/.test(text)) return commit(edit);
        // plain typing: the input keeps its own caret, so nothing is asked of it
        rows.current = edit.rows;
        render();
        noteTouch();
        notify.current(read());
      },
      onSelection: (id, start, end) => caret.current.set(id, { start, end }),
      enter: (id) => {
        const at = caret.current.get(id);
        const row = current().find((r) => r.id === id);
        const end = row?.text.length ?? 0;
        commit(bodyBlocks.splitRow(current(), id, at?.start ?? end, at?.end ?? end, newId));
      },
      backspace: (id) => {
        const at = caret.current.get(id);
        // a caret never reported could be anywhere: only an empty row is surely at its start
        const unknown = !at && (current().find((r) => r.id === id)?.text ?? '') !== '';
        if (unknown || (at && (at.start !== 0 || at.end !== 0))) return false;
        const edit = bodyBlocks.backspaceAtStart(current(), id);
        if (!edit) return false;
        commit(edit);
        return true;
      },
      toggle: (id) => commit({ rows: bodyBlocks.toggleRow(current(), id) }),
      checklist: () => commit(bodyBlocks.toChecklistRows(current(), newId)),
      tag: () => commit(bodyBlocks.appendTag(current())),
      focusAt: (where) => {
        const row = where === 'start' ? current()[0] : current()[current().length - 1];
        if (!row) return;
        ask(row.id, where === 'start' ? 0 : row.text.length);
        render();
      },
    };
  }, [newId]);
}
