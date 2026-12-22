import { useCallback, useMemo, useReducer, useRef } from 'react';
import {
  backspaceUnderImage,
  bodyBlocks,
  insertImageRows,
  isImageRow,
  reparse,
  withTail,
  type Spot,
} from '@cache/core';
import { reuseIds, typedNative, type RowBehind } from '../../lib/rowsEdit';
import { noteTouch } from '../lock/activity';
import { isOpen } from '../lock/lockStore';
import type { Anchor } from '../images/pickDestination';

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
  /** A row's text changed on the keyboard; the caret is worked out from the selection reported before. */
  onText: (id: number, text: string) => void;
  onSelection: (id: number, start: number, end: number) => void;
  /** A row took the caret: an empty one reports no selection of its own. */
  onFocus: (id: number) => void;
  enter: (id: number) => void;
  /** An Enter that came after the last one, before its row had the caret: it splits the row the caret was sent to. */
  enterAgain: () => void;
  /** Backspace at the start of a row; false when the keyboard should do its own thing. */
  backspace: (id: number) => boolean;
  toggle: (id: number) => void;
  checklist: () => void;
  /** Adds a `#` after the last row's text, ready for the tag name. */
  tag: () => void;
  /** Puts the caret at the start of the first row or the end of the last (under a final image, a new row). */
  focusAt: (where: 'start' | 'end') => void;
  /** Where the caret is (or was last): a row and a character of its text; null when its row is gone. */
  spot: (id?: number) => Spot | null;
  /** A spot by row position, which outlives this editor (an app Android killed meanwhile). */
  anchorOf: (at: Spot | null) => Anchor | null;
  spotAt: (anchor: Anchor | null) => Spot | null;
  /** Image token lines on rows of their own at `at`, or at the end; the caret lands after them. */
  insertImages: (lines: string[], at: Spot | null) => void;
  /** Replaces everything with a changed body and announces it; unchanged rows stay mounted. */
  write: (markdown: string) => void;
}

/**
 * The rows of a note body, edited the way the web does it (core's `bodyBlocks`): Enter continues
 * a list, Backspace at the start of an item ends it, `- ` `1. ` `[] ` start items. Every change
 * counts as use of the phone for "Lock after" and tells `onChange` the markdown. While Cache is
 * locked nothing is taken: the hidden screen does not change.
 */
export function useRowsEditor(initial: string, onChange: (markdown: string) => void): RowsEditor {
  const counter = useRef(0);
  const newId = useCallback(() => ++counter.current, []);
  const rows = useRef<Row[] | undefined>(undefined);
  rows.current ??= withTail(bodyBlocks.parseRows(initial, newId), newId);
  const lastRow = useRef<number | null>(null);
  const focus = useRef<RowFocus | null>(null);
  /** What a row's input may still hold after a typed mark (see `Behind`). */
  const behind = useRef<RowBehind | null>(null);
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
      if (!isOpen()) return;
      behind.current = null;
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
        // rows keep their ids by position, so a focused input stays mounted with its caret
        rows.current = withTail(bodyBlocks.parseRows(markdown, reuseIds(current(), newId)), newId);
        focus.current = null;
        behind.current = null;
        render();
      },
      onText: (id, text) => {
        if (!isOpen()) return;
        const typed = typedNative(
          current(),
          id,
          text,
          newId,
          behind.current,
          Date.now(),
          caret.current.get(id),
        );
        const edit = typed.edit;
        if (edit.focus || /[\r\n]/.test(text)) commit(edit);
        else {
          // plain typing: the input keeps its own caret, so nothing is asked of it
          rows.current = edit.rows;
          render();
          noteTouch();
          notify.current(read());
        }
        behind.current = typed.behind;
      },
      onSelection: (id, start, end) => {
        // another row took the caret
        if (behind.current?.kind.id !== id) behind.current = null;
        lastRow.current = id;
        caret.current.set(id, { start, end });
      },
      onFocus: (id) => {
        lastRow.current = id;
      },
      enter: (id) => {
        const at = caret.current.get(id);
        const row = current().find((r) => r.id === id);
        const end = row?.text.length ?? 0;
        commit(bodyBlocks.splitRow(current(), id, at?.start ?? end, at?.end ?? end, newId));
      },
      enterAgain: () => {
        const f = focus.current;
        if (f) commit(bodyBlocks.splitRow(current(), f.id, f.offset, f.offset, newId));
      },
      backspace: (id) => {
        const at = caret.current.get(id);
        // a caret never reported could be anywhere: only an empty row is surely at its start
        const unknown = !at && (current().find((r) => r.id === id)?.text ?? '') !== '';
        if (unknown || (at && (at.start !== 0 || at.end !== 0))) return false;
        // never merged into an image's line: an empty row under it goes, the image stays
        const under = backspaceUnderImage(current(), id);
        if (under) {
          if (under !== current()) commit({ rows: under });
          return true;
        }
        const edit = bodyBlocks.backspaceAtStart(current(), id);
        if (!edit) return false;
        commit(edit);
        return true;
      },
      toggle: (id) => commit({ rows: bodyBlocks.toggleRow(current(), id) }),
      checklist: () => {
        const before = current();
        const edit = bodyBlocks.toChecklistRows(before, newId);
        // an image line stays an image, not a task
        commit({
          ...edit,
          rows: edit.rows.map((r) => before.find((b) => b.id === r.id && isImageRow(b)) ?? r),
        });
      },
      tag: () => commit(bodyBlocks.appendTag(withTail(current(), newId))),
      spot: (id) => {
        const row = current().find((r) => r.id === (id ?? lastRow.current));
        return row
          ? { id: row.id, offset: caret.current.get(row.id)?.start ?? row.text.length }
          : null;
      },
      anchorOf: (at) => {
        const row = at ? current().findIndex((r) => r.id === at.id) : -1;
        return at && row >= 0 ? { row, offset: at.offset } : null;
      },
      spotAt: (anchor) => {
        const row = anchor ? current()[anchor.row] : undefined;
        return anchor && row
          ? { id: row.id, offset: Math.min(anchor.offset, row.text.length) }
          : null;
      },
      insertImages: (lines, at) => {
        commit(insertImageRows(current(), lines, at, newId));
      },
      write: (markdown) => commit({ rows: withTail(reparse(current(), markdown, newId), newId) }),
      focusAt: (where) => {
        behind.current = null;
        if (where === 'end' && isImageRow(current().at(-1)!)) {
          rows.current = withTail(current(), newId);
          ask(current().at(-1)!.id, 0);
          return render();
        }
        const row = where === 'start' ? current()[0] : current()[current().length - 1];
        if (!row) return;
        ask(row.id, where === 'start' ? 0 : row.text.length);
        render();
      },
    };
  }, [newId]);
}
