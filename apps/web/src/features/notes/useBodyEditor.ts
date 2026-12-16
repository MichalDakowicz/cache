import { useCallback, useLayoutEffect, useMemo, useReducer, useRef } from 'react';
import { bodyBlocks, isList, ruleRows, tabText } from '@cache/core';
import { appendReminder } from './reminderRow';
import { clampRow } from '../sync/openRowVerdict';
import { caretRect, focusRow, onEdgeLine, selectionIn } from './rowCaret';
import { useRowSpan } from './useRowSpan';
import { useSpanUndo } from './useSpanUndo';
import { insertWikilink, opensWikilink } from './wikiText';
import { asksForAll, isUndo } from '../../lib/typedKey';

export interface BodyEditor {
  rows: bodyBlocks.Row[];
  /** The element holding the rows, for reading what the browser has selected in them. */
  box: React.RefObject<HTMLDivElement>;
  /** A mouse press on a row's text, which may become a drag across rows. */
  press: (e: React.MouseEvent) => void;
  register: (id: number) => (el: HTMLElement | null) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLElement>, id: number) => void;
  onInput: (e: React.FormEvent<HTMLElement>, id: number) => void;
  onPaste: (e: React.ClipboardEvent<HTMLElement>, id: number) => void;
  onCompositionStart: () => void;
  onCompositionEnd: (e: React.CompositionEvent<HTMLElement>, id: number) => void;
  toggle: (id: number) => void;
  focus: (at?: 'start' | 'end') => void;
  /** Markdown for what is written now. */
  read: () => string;
  /** Replaces everything with the given markdown, without announcing a change. */
  reset: (markdown: string) => void;
  checklist: () => void;
  addTag: () => void;
  /** Adds a `remind me ` line at the end for the time to be typed in plain words. */
  remind: () => void;
  /** Asks for the note picker at the caret; the pick goes in through insertLink. */
  linkHere: () => void;
  insertLink: (title: string) => void;
  caret: () => { row: number; offset: number } | null;
  place: (row: number, offset: number) => void;
}

const NBSP = new RegExp(String.fromCharCode(160), 'g');
const readText = (el: HTMLElement) => (el.textContent ?? '').replace(NBSP, ' ');

/** The rows of a note body. Row text lives in the DOM while typing; structure changes re-render. */
export function useBodyEditor(
  initial: string,
  onChange: (markdown: string) => void,
  onWiki?: (at: DOMRect) => void,
): BodyEditor {
  const counter = useRef(0);
  const newId = useCallback(() => ++counter.current, []);
  const rows = useRef<bodyBlocks.Row[]>();
  rows.current ??= bodyBlocks.parseRows(initial, newId);
  const [, render] = useReducer((n: number) => n + 1, 0);
  const els = useRef(new Map<number, HTMLElement>());
  const box = useRef<HTMLDivElement>(null);
  const pending = useRef<bodyBlocks.Focus | null>(null);
  const composing = useRef(false);
  const notify = useRef(onChange);
  notify.current = onChange;
  const wiki = useRef(onWiki);
  wiki.current = onWiki;
  const anchor = useRef<bodyBlocks.Focus | null>(null);
  const release = useRef(() => {});
  const selectAll = useRef(() => {});

  const current = () => rows.current ?? [];
  const read = useCallback(() => bodyBlocks.serializeRows(rows.current ?? []), []);
  const commit = useCallback(
    (edit: bodyBlocks.Edit) => {
      release.current();
      rows.current = edit.rows;
      pending.current = edit.focus ?? null;
      render();
      notify.current(read());
    },
    [read],
  );

  const spanUndo = useSpanUndo(read, commit);

  // Puts row text into the DOM after structure changes and restores the caret.
  useLayoutEffect(() => {
    current().forEach((row) => {
      const el = els.current.get(row.id);
      if (el && readText(el) !== row.text) el.textContent = row.text;
    });
    const at = pending.current;
    pending.current = null;
    const el = at && els.current.get(at.id);
    if (el && at) focusRow(el, at.offset);
  });

  const api = useMemo<Omit<BodyEditor, 'rows' | 'box' | 'press'>>(() => {
    const move = (id: number, step: number, offset: number) => {
      const target = current()[current().findIndex((r) => r.id === id) + step];
      const el = target && els.current.get(target.id);
      if (!el || !target) return false;
      focusRow(el, Math.min(offset, target.text.length));
      return true;
    };

    const synced = (el: HTMLElement, id: number, typed: boolean) => {
      const before = ruleRows(current()).join();
      rows.current = bodyBlocks.setText(current(), id, readText(el));
      // a line that turns into a rule, or stops being one, needs its class re-drawn
      if (ruleRows(current()).join() !== before) render();
      const box = typed ? bodyBlocks.typedMarker(current(), id, selectionIn(el).start) : null;
      if (box) commit(box);
      else notify.current(read());
      const at = selectionIn(el).start;
      if (typed && !box && opensWikilink(readText(el), at)) ask(el, id, at);
    };

    const ask = (el: HTMLElement, id: number, offset: number) => {
      anchor.current = { id, offset };
      wiki.current?.(caretRect(el));
    };

    return {
      register: (id) => (el) => {
        if (el) els.current.set(id, el);
        else els.current.delete(id);
      },
      onKeyDown: (e, id) => {
        if (composing.current || e.nativeEvent.isComposing) return;
        const { start, end } = selectionIn(e.currentTarget);
        const length = readText(e.currentTarget).length;
        if (isUndo(e) && spanUndo.undo()) {
          e.preventDefault();
        } else if (current().length > 1 && asksForAll(e, { start, end }, length)) {
          e.preventDefault();
          selectAll.current();
        } else if (e.key === 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey) {
          const shifted = bodyBlocks.shiftLevel(current(), id, e.shiftKey ? -1 : 1);
          const row = current().find((r) => r.id === id);
          if (shifted) {
            e.preventDefault();
            commit({ rows: shifted });
          } else if (row && !isList(row)) {
            e.preventDefault();
            const out = tabText(readText(e.currentTarget), start, end, e.shiftKey);
            const rows = out && bodyBlocks.setText(current(), id, out.text);
            if (out && rows) commit({ rows, focus: { id, offset: out.offset } });
          }
        } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          commit(bodyBlocks.splitRow(current(), id, start, end, newId));
        } else if (e.key === 'Backspace' && start === 0 && end === 0) {
          const edit = bodyBlocks.backspaceAtStart(current(), id);
          if (edit) {
            e.preventDefault();
            commit(edit);
          }
        } else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !e.shiftKey && !e.altKey) {
          const up = e.key === 'ArrowUp';
          if (onEdgeLine(e.currentTarget, up ? 'first' : 'last') && move(id, up ? -1 : 1, start)) {
            e.preventDefault();
          }
        }
      },
      onInput: (e, id) => {
        const typed = (e.nativeEvent as InputEvent).inputType === 'insertText';
        synced(e.currentTarget, id, typed && !composing.current);
      },
      onPaste: (e, id) => {
        const text = e.clipboardData.getData('text/plain');
        if (!/[\r\n]/.test(text)) return;
        e.preventDefault();
        const { start, end } = selectionIn(e.currentTarget);
        commit(bodyBlocks.pasteRows(current(), id, start, end, text, newId));
      },
      onCompositionStart: () => {
        composing.current = true;
      },
      onCompositionEnd: (e, id) => {
        composing.current = false;
        synced(e.currentTarget, id, false);
      },
      toggle: (id) => commit({ rows: bodyBlocks.toggleRow(current(), id) }),
      focus: (at = 'end') => {
        const row = at === 'start' ? current()[0] : current()[current().length - 1];
        const el = row && els.current.get(row.id);
        if (el && row) focusRow(el, at === 'start' ? 0 : row.text.length);
      },
      read,
      reset: (markdown) => {
        release.current();
        spanUndo.forget();
        rows.current = bodyBlocks.parseRows(markdown, newId);
        pending.current = null;
        render();
      },
      linkHere: () => {
        const row = current().find((r) => els.current.get(r.id)?.contains(document.activeElement));
        const el = row && els.current.get(row.id);
        if (el && row) ask(el, row.id, selectionIn(el).start);
      },
      insertLink: (title) => {
        const at = anchor.current ?? { id: current().at(-1)?.id ?? 0, offset: Infinity };
        const row = current().find((r) => r.id === at.id);
        if (!row) return;
        const next = insertWikilink(row.text, Math.min(at.offset, row.text.length), title);
        commit({
          rows: bodyBlocks.setText(current(), row.id, next.text),
          focus: { id: row.id, offset: next.offset },
        });
      },
      caret: () => {
        const row = current().findIndex((r) =>
          els.current.get(r.id)?.contains(document.activeElement),
        );
        const el = els.current.get(current()[row]?.id ?? -1);
        return el ? { row, offset: selectionIn(el).start } : null;
      },
      place: (row, offset) => {
        // a line that is gone after a swap puts the caret on the last one
        const target = current()[clampRow(row, current().length)];
        const el = target && els.current.get(target.id);
        if (el && target) focusRow(el, Math.min(offset, target.text.length));
      },
      checklist: () => commit(bodyBlocks.toChecklistRows(current(), newId)),
      addTag: () => commit(bodyBlocks.appendTag(current())),
      remind: () => commit(appendReminder(current(), newId)),
    };
  }, [commit, read, newId, spanUndo]);

  const span = useRowSpan({
    box,
    rows: current,
    commit,
    newId,
    place: api.place,
    replaced: spanUndo.keep,
  });
  release.current = span.release;
  selectAll.current = span.all;

  return { ...api, rows: current(), box, press: span.press };
}
