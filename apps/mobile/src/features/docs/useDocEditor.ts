import { useCallback, useMemo, useReducer, useRef, useState } from 'react';
import {
  backspace as backEdit,
  classify,
  enter as enterEdit,
  joinImages,
  splitImages,
  spotAt,
  tableDelete,
  tableLeave,
  toggleTask,
  type DocEdit,
} from '@cache/core';
import { createCaretAsk } from '../../lib/caretAsk';
import { realignIds, remapActive, type DocActive } from '../../lib/docBlocks';
import { docBase, prefixLen, replaceRow, typedPlain, type DocBehind } from '../../lib/docCaret';
import { pasteEdit } from '../../lib/docPaste';
import { noteTouch } from '../lock/activity';
import { isOpen } from '../lock/lockStore';
import { tableEdit } from './tableEdit';

/** Where the caret goes in the active input; `n` changes with every request so asking twice still moves it. */
export interface DocAsk {
  offset: number;
  n: number;
  /** A tap asked for it: the keyboard comes back if Back hid it. */
  show?: boolean;
}

/** What the table hook needs from the editor. */
export interface EditCtx {
  lines: () => string[];
  put: (edit: DocEdit) => void;
  store: (next: string[]) => void;
  focus: (row: number, cell: number, offset: number) => void;
  sel: { current: { start: number; end: number } };
  redraw: () => void;
}

/**
 * A doc as its lines. Only the active line is an input; every edit (Enter, Backspace, a typed
 * mark, a paste, a table key) goes through core's helpers, the same as the web. Nothing is taken
 * while Cache is locked, and each change counts as use of the phone and tells `onChange` the text.
 * Header and attachment lines are kept apart (`frame`) and joined back on reading; an image line in
 * the text is drawn as its picture and never takes the caret.
 */
export function useDocEditor(initial: string, onChange: (body: string) => void) {
  const counter = useRef(0);
  const fresh = useCallback(() => ++counter.current, []);
  const lines = useRef<string[]>(undefined);
  const ids = useRef<number[]>([]);
  const [opened] = useState(() => splitImages(initial));
  const frame = useRef(opened);
  if (!lines.current) {
    lines.current = opened.text.split('\n');
    ids.current = lines.current.map(fresh);
  }
  const active = useRef<DocActive | null>(null);
  const ask = useRef<DocAsk | null>(null);
  /** First line of the table picked for deletion, or -1. */
  const picked = useRef(-1);
  const sel = useRef({ start: 0, end: 0 });
  const [caret] = useState(() => createCaretAsk());
  /** What the active input may still hold after a typed mark (see `Behind`). */
  const behind = useRef<DocBehind | null>(null);
  const [version, render] = useReducer((n: number) => n + 1, 0);
  const ver = useRef(0);
  ver.current = version;
  /** Changes when the whole text is replaced: an input drawn before that is not listened to. */
  const epoch = useRef(0);
  /** Changes when another input takes the caret (or every input is redrawn): late selection and blur from an old one are dropped. */
  const act = useRef(0);
  const notify = useRef(onChange);
  notify.current = onChange;

  const api = useMemo(() => {
    const cur = () => lines.current ?? [];
    const read = () => joinImages({ ...frame.current, text: cur().join('\n') });
    const isImage = (row: number) => classify(cur())[row]?.kind === 'image';
    const focus = (row: number, cell: number, offset: number) => {
      const a = active.current;
      if (!a || a.row !== row || a.cell !== cell) act.current++;
      behind.current = null;
      active.current = { row, cell };
      ask.current = { offset, n: (ask.current?.n ?? 0) + 1 };
      sel.current = { start: offset, end: offset };
      caret.ask(offset);
    };
    const place = (row: number, col: number) => {
      const next = cur();
      if (isImage(row)) return void (active.current = null);
      const spot = spotAt(next, row, col);
      const rest = spot.cell >= 0 ? spot.offset : spot.offset - prefixLen(classify(next)[spot.row]);
      focus(spot.row, spot.cell, Math.max(0, rest));
    };
    const changed = () => {
      render();
      noteTouch();
      notify.current(read());
    };
    const store = (next: string[], at?: { row: number; col: number }) => {
      if (!isOpen()) return;
      behind.current = null;
      ids.current = realignIds(cur(), ids.current, next, fresh);
      lines.current = next;
      picked.current = -1;
      if (at) place(at.row, at.col);
      // the line typed in became an image (a pasted token): nothing is left to type in
      else if (active.current && isImage(active.current.row)) active.current = null;
      changed();
    };
    const put = (edit: DocEdit) => store(edit.lines, { row: edit.row, col: edit.col });
    const ctx: EditCtx = { lines: cur, put, store, focus, sel, redraw: render };
    const activate = (row: number, offset?: number) => {
      if (isImage(row)) return;
      picked.current = -1;
      const text = cur()[row] ?? '';
      focus(row, -1, offset ?? text.length - prefixLen(classify(cur())[row]));
      if (ask.current) ask.current.show = true;
      render();
    };
    const table = tableEdit(ctx);
    const enter = (row: number) => {
      const lines = cur();
      const text = lines[row] ?? '';
      const p = prefixLen(classify(lines)[row]);
      const start = Math.min(p + sel.current.start, text.length);
      const end = Math.min(p + sel.current.end, text.length);
      const cut =
        start === end ? lines : replaceRow(lines, row, text.slice(0, start) + text.slice(end));
      put(enterEdit(cut, row, start));
    };
    return {
      ...table,
      get lines() {
        return cur();
      },
      get ids() {
        return ids.current;
      },
      /** The header and attachment lines, drawn around the text. */
      get frame() {
        return frame.current;
      },
      get version() {
        return ver.current;
      },
      get active() {
        return active.current;
      },
      get ask() {
        return ask.current;
      },
      get picked() {
        return picked.current;
      },
      get epoch() {
        return epoch.current;
      },
      get act() {
        return act.current;
      },
      /**
       * Whether an input drawn at `drawn` still shows this text (a late event from a replaced one is
       * dropped) and, given its `activation`, still holds the caret.
       */
      current: (drawn: number, activation?: number) =>
        drawn === epoch.current && (activation === undefined || activation === act.current),
      sel,
      read,
      /** Puts a whole text in (the other device's, a conflict choice) without announcing a change. */
      reset: (body: string) => {
        frame.current = splitImages(body);
        const next = frame.current.text.split('\n');
        const nextIds = realignIds(cur(), ids.current, next, fresh);
        active.current = remapActive(active.current, cur(), next);
        ids.current = nextIds;
        lines.current = next;
        // the inputs are drawn anew (keyed on the epoch): the surviving caret goes back where it was
        epoch.current++;
        act.current++;
        behind.current = null;
        if (active.current) ask.current = { offset: sel.current.start, n: (ask.current?.n ?? 0) + 1 };
        picked.current = -1;
        render();
      },
      /** Puts a changed body in (an image's line) and announces it; the caret's line keeps its input. */
      write: (body: string) => {
        if (!isOpen()) return;
        frame.current = splitImages(body);
        const next = frame.current.text.split('\n');
        active.current = remapActive(active.current, cur(), next);
        store(next);
      },
      activate,
      /** A tap below the text: the caret at the end, below a table or an image if the doc ends in one. */
      focusEnd: () => {
        const last = cur().length - 1;
        if (classify(cur())[last]?.kind === 'table') return put(tableLeave(cur(), last));
        if (!isImage(last)) return activate(last);
        // a line to write on, saved only once something is typed
        lines.current = [...cur(), ''];
        ids.current = [...ids.current, fresh()];
        activate(last + 1);
      },
      blur: (activation: number) =>
        setTimeout(() => {
          if (active.current && activation === act.current) {
            active.current = null;
            render();
          }
        }, 60),
      onSelection: (start: number, end: number) => {
        if (!caret.real(start, end)) return;
        sel.current = { start, end };
      },
      onText: (row: number, text: string) => {
        if (!isOpen()) return;
        caret.typed();
        const lines = cur();
        const base = docBase(lines, row, text, behind.current, Date.now());
        if (/[\r\n]/.test(text)) {
          return put(pasteEdit(lines, row, base.from, base.before, text, base.raw ? undefined : sel.current));
        }
        const t = typedPlain(lines, row, text, sel.current, base);
        store(t.lines, t.moved ? { row, col: t.col } : undefined);
        const line = t.lines[row] ?? '';
        behind.current = t.moved ? { row, from: base.from, line, raw: text, at: Date.now() } : null;
      },
      enter,
      /** An Enter that reached the input the last one left: it goes where the caret went. */
      enterAgain: () => {
        const a = active.current;
        if (a && a.cell >= 0) table.cellEnter(a.row, a.cell);
        else if (a) enter(a.row);
      },
      /** Backspace pressed at the start of a line's input: its marker goes, or it joins the line above. */
      backspace: (row: number) => {
        if (sel.current.start !== 0 || sel.current.end !== 0) return;
        const del = tableDelete(cur(), row, 'backspace', picked.current);
        if (del?.edit) return put(del.edit);
        if (del) {
          picked.current = del.sel;
          return render();
        }
        const edit = backEdit(cur(), row);
        // text right under an image stays where it is, and so does its caret
        if (edit && !(edit.lines === cur() && isImage(edit.row))) put(edit);
      },
      toggle: (row: number) => store(toggleTask(cur(), row)),
    };
  }, [fresh]);

  return api;
}
export type DocEditorApi = ReturnType<typeof useDocEditor>;
