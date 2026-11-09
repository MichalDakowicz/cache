import { useCallback, useLayoutEffect, useMemo, useReducer, useRef } from 'react';
import {
  appendTag,
  backspaceAtStart,
  parseRows,
  pasteRows,
  serializeRows,
  setText,
  shiftLevel,
  splitRow,
  toChecklistRows,
  toggleRow,
  typedMarker,
  type Edit,
  type Focus,
  type Row,
} from './bodyBlocks';
import { focusRow, onEdgeLine, selectionIn } from './rowCaret';

export interface BodyEditor {
  rows: Row[];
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
}

const NBSP = new RegExp(String.fromCharCode(160), 'g');
const readText = (el: HTMLElement) => (el.textContent ?? '').replace(NBSP, ' ');

/** The rows of a note body. Row text lives in the DOM while typing; structure changes re-render. */
export function useBodyEditor(initial: string, onChange: (markdown: string) => void): BodyEditor {
  const counter = useRef(0);
  const newId = useCallback(() => ++counter.current, []);
  const rows = useRef<Row[]>();
  rows.current ??= parseRows(initial, newId);
  const [, render] = useReducer((n: number) => n + 1, 0);
  const els = useRef(new Map<number, HTMLElement>());
  const pending = useRef<Focus | null>(null);
  const composing = useRef(false);
  const notify = useRef(onChange);
  notify.current = onChange;

  const current = () => rows.current ?? [];
  const read = useCallback(() => serializeRows(rows.current ?? []), []);
  const commit = useCallback(
    (edit: Edit) => {
      rows.current = edit.rows;
      pending.current = edit.focus ?? null;
      render();
      notify.current(read());
    },
    [read],
  );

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

  const api = useMemo<Omit<BodyEditor, 'rows'>>(() => {
    const move = (id: number, step: number, offset: number) => {
      const target = current()[current().findIndex((r) => r.id === id) + step];
      const el = target && els.current.get(target.id);
      if (!el || !target) return false;
      focusRow(el, Math.min(offset, target.text.length));
      return true;
    };

    const synced = (el: HTMLElement, id: number, typed: boolean) => {
      rows.current = setText(current(), id, readText(el));
      const box = typed ? typedMarker(current(), id, selectionIn(el).start) : null;
      if (box) commit(box);
      else notify.current(read());
    };

    return {
      register: (id) => (el) => {
        if (el) els.current.set(id, el);
        else els.current.delete(id);
      },
      onKeyDown: (e, id) => {
        if (composing.current || e.nativeEvent.isComposing) return;
        const { start, end } = selectionIn(e.currentTarget);
        if (e.key === 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey) {
          const shifted = shiftLevel(current(), id, e.shiftKey ? -1 : 1);
          if (shifted) {
            e.preventDefault();
            commit({ rows: shifted });
          }
        } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          commit(splitRow(current(), id, start, end, newId));
        } else if (e.key === 'Backspace' && start === 0 && end === 0) {
          const edit = backspaceAtStart(current(), id);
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
        commit(pasteRows(current(), id, start, end, text, newId));
      },
      onCompositionStart: () => {
        composing.current = true;
      },
      onCompositionEnd: (e, id) => {
        composing.current = false;
        synced(e.currentTarget, id, false);
      },
      toggle: (id) => commit({ rows: toggleRow(current(), id) }),
      focus: (at = 'end') => {
        const row = at === 'start' ? current()[0] : current()[current().length - 1];
        const el = row && els.current.get(row.id);
        if (el && row) focusRow(el, at === 'start' ? 0 : row.text.length);
      },
      read,
      reset: (markdown) => {
        rows.current = parseRows(markdown, newId);
        pending.current = null;
        render();
      },
      checklist: () => commit(toChecklistRows(current(), newId)),
      addTag: () => commit(appendTag(current())),
    };
  }, [commit, read, newId]);

  return { ...api, rows: current() };
}
