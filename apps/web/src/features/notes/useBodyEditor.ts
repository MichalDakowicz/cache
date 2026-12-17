import { useCallback, useLayoutEffect, useMemo, useReducer, useRef } from 'react';
import {
  bodyBlocks,
  insertImageRows,
  isImageRow,
  isList,
  reparse,
  ruleRows,
  tabText,
  type Spot,
  withTail,
} from '@cache/core';
import { appendReminder } from './reminderRow';
import { clampRow } from '../sync/openRowVerdict';
import { caretRect, focusRow, offsetOf, onEdgeLine, selectionIn } from './rowCaret';
import { caretAtPoint } from '../docs/rowPoint';
import { underImage } from './underImage';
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
  /** Replaces everything with a changed body and announces it; unchanged rows stay mounted. */
  write: (markdown: string) => void;
  /** Image token lines on rows of their own at `at`, or at the end. */
  insertImages: (lines: string[], at: Spot | null) => void;
  /** Where the caret is, or what is under a point of the screen. */
  spot: (point?: { x: number; y: number }) => Spot | null;
  /** The caret or focus goes to the row above or below. */
  step: (id: number, by: -1 | 1) => void;
  /** Rows of images just added, which grow into their place. */
  fresh: Set<number>;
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
  rows.current ??= withTail(bodyBlocks.parseRows(initial, newId), newId);
  const fresh = useRef(new Set<number>());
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
    (edit: bodyBlocks.Edit, tail = true) => {
      release.current();
      rows.current = tail ? withTail(edit.rows, newId) : edit.rows;
      pending.current = edit.focus ?? null;
      render();
      notify.current(read());
    },
    [read, newId],
  );

  const spanUndo = useSpanUndo(read, commit);

  /** The caret goes into a text row; an image row takes the focus itself. */
  const focusAt = useCallback((id: number, offset: number): boolean => {
    const row = (rows.current ?? []).find((r) => r.id === id);
    if (row && isImageRow(row)) {
      const at = (rows.current ?? []).indexOf(row);
      const figure = box.current?.children[at]?.querySelector<HTMLElement>('.img');
      figure?.focus();
      return !!figure;
    }
    const el = els.current.get(id);
    if (el && row) focusRow(el, Math.min(offset, row.text.length));
    return !!el;
  }, []);

  // Puts row text into the DOM after structure changes and restores the caret.
  useLayoutEffect(() => {
    current().forEach((row) => {
      const el = els.current.get(row.id);
      if (el && readText(el) !== row.text) el.textContent = row.text;
    });
    const at = pending.current;
    pending.current = null;
    if (at) focusAt(at.id, at.offset);
    fresh.current.clear();
  });

  const api = useMemo<Omit<BodyEditor, 'rows' | 'box' | 'press' | 'fresh'>>(() => {
    const move = (id: number, step: number, offset: number) => {
      const target = current()[current().findIndex((r) => r.id === id) + step];
      return !!target && focusAt(target.id, offset);
    };

    const synced = (el: HTMLElement, id: number, typed: boolean) => {
      const before = ruleRows(current()).join();
      rows.current = bodyBlocks.setText(current(), id, readText(el));
      // a line that turns into a rule (or back), or into a pasted image line, needs re-drawing
      const image = current().some((r) => r.id === id && isImageRow(r));
      if (image || ruleRows(current()).join() !== before) render();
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
          const under = underImage(current(), id);
          if (under) {
            e.preventDefault();
            // no blank row comes back under the image until the person moves below it
            if ('edit' in under) commit(under.edit, false);
            else focusAt(under.focus, 0);
            return;
          }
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
        // the end is under a final image: the row to write in is made now
        if (at === 'end' && isImageRow(current().at(-1)!)) {
          rows.current = withTail(current(), newId);
          pending.current = { id: current().at(-1)!.id, offset: 0 };
          render();
          return;
        }
        const row = at === 'start' ? current()[0] : current()[current().length - 1];
        if (row) focusAt(row.id, at === 'start' ? 0 : row.text.length);
      },
      read,
      reset: (markdown) => {
        release.current();
        spanUndo.forget();
        rows.current = withTail(bodyBlocks.parseRows(markdown, newId), newId);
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
        if (target) focusAt(target.id, offset);
      },
      write: (markdown) => commit({ rows: reparse(current(), markdown, newId) }),
      insertImages: (lines, at) => {
        const { added, ...edit } = insertImageRows(current(), lines, at, newId);
        fresh.current = new Set(added);
        commit(edit);
      },
      spot: (point) => {
        const at = point ? caretAtPoint(point.x, point.y) : null;
        const inside = at?.node ?? document.activeElement;
        const i = [...(box.current?.children ?? [])].findIndex((c) => c.contains(inside));
        const row = current()[i];
        if (!row) return null;
        const el = els.current.get(row.id);
        if (!el) return { id: row.id, offset: Infinity };
        if (at && el.contains(at.node))
          return { id: row.id, offset: offsetOf(el, at.node, at.offset) };
        return { id: row.id, offset: point ? Infinity : selectionIn(el).start };
      },
      step: (id, by) => {
        const last = current().at(-1);
        if (by === 1 && last?.id === id) api.focus('end');
        else void move(id, by, 0);
      },
      checklist: () => {
        const before = current();
        const edit = bodyBlocks.toChecklistRows(before, newId);
        // an image line stays an image, not a task
        const rows = edit.rows.map((r) => before.find((b) => b.id === r.id && isImageRow(b)) ?? r);
        commit({ ...edit, rows });
      },
      addTag: () => commit(bodyBlocks.appendTag(current())),
      remind: () => commit(appendReminder(current(), newId)),
    };
  }, [commit, read, newId, focusAt, spanUndo]);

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

  return { ...api, rows: current(), box, press: span.press, fresh: fresh.current };
}
