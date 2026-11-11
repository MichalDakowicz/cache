import { useCallback, useLayoutEffect, useMemo, useReducer, useRef } from 'react';
import { focusRow, onEdgeLine, selectionIn } from '../notes/rowCaret';
import {
  backspace,
  enter,
  forwardDelete,
  pasteLines,
  shiftItem,
  splitBroken,
  toggleTask,
  type Edit,
} from './docEdit';
import { pasteTable, tableTab } from './docTable';
import { History, type Snapshot } from './docHistory';
import { classify, codeEdges, type Edge, type LineInfo } from './docLines';
import { clearSyntax, paintSyntax } from './syntaxHighlight';
import type { EditHandlers } from './DocRow';

export interface DocEditor {
  lines: string[];
  infos: LineInfo[];
  edges: Edge[];
  /** The line being edited, or -1 while the doc is only being read. */
  active: number;
  edit: EditHandlers;
  activate: (row: number, col: number) => void;
  toggle: (row: number) => void;
  /** The caret goes to the end of the last line. */
  focusEnd: () => void;
  read: () => string;
}

const NBSP = new RegExp(String.fromCharCode(160), 'g');
const readText = (el: HTMLElement) => (el.textContent ?? '').replace(NBSP, ' ');
const replaceAt = (lines: string[], row: number, text: string) => {
  const next = lines.slice();
  next[row] = text;
  return next;
};

/**
 * A doc as the lines of its markdown. Only the line being edited is an editable element
 * (raw text, syntax faint); every other line is shown as it reads. Structure changes go
 * through docEdit; the typed text of the active line lives in the DOM until the next change.
 */
export function useDocEditor(
  initial: string,
  onChange: (body: string) => void,
  startActive: boolean,
): DocEditor {
  const lines = useRef(initial.split('\n'));
  const active = useRef(startActive ? 0 : -1);
  const pending = useRef<number | null>(startActive ? (lines.current[0]?.length ?? 0) : null);
  const [, render] = useReducer((n: number) => n + 1, 0);
  const el = useRef<HTMLElement | null>(null);
  const history = useRef(new History());
  const notify = useRef(onChange);
  notify.current = onChange;

  const read = useCallback(() => lines.current.join('\n'), []);
  const caret = () => (el.current ? selectionIn(el.current) : { start: 0, end: 0 });

  const sync = () => {
    const e = el.current;
    if (e && active.current >= 0)
      lines.current = replaceAt(lines.current, active.current, readText(e));
  };
  const snapshot = (col: number): Snapshot => ({ lines: lines.current, row: active.current, col });
  const show = (to: Snapshot | Edit) => {
    lines.current = to.lines;
    active.current = to.row;
    pending.current = to.col;
    render();
    notify.current(read());
  };
  /** Records an undo step, then applies a structural edit. Call after sync(). */
  const apply = (edit: Edit, col: number) => {
    history.current.record(snapshot(col), false);
    show(edit);
  };

  /** A structural edit; one that changes no text only moves the caret and is not an undo step. */
  const commit = (edit: Edit, col: number) => {
    if (edit.lines === lines.current) activate(edit.row, edit.col);
    else apply(edit, col);
  };

  const activate = useCallback((row: number, col: number) => {
    sync();
    active.current = row;
    pending.current = col;
    render();
  }, []);

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLElement>) => {
      if (e.nativeEvent.isComposing) return;
      const key = e.key.toLowerCase();
      const row = active.current;
      const { start, end } = caret();
      if ((e.ctrlKey || e.metaKey) && !e.altKey && (key === 'z' || key === 'y')) {
        e.preventDefault();
        sync();
        const now = snapshot(start);
        const to =
          key === 'y' || e.shiftKey ? history.current.redo(now) : history.current.undo(now);
        if (to) show(to);
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      sync();
      const text = lines.current[row] ?? '';
      const collapsed = start === end;
      const move = (to: number, col: number) => {
        e.preventDefault();
        activate(to, col);
      };
      if (key === 'enter') {
        e.preventDefault();
        const cut = collapsed
          ? lines.current
          : replaceAt(lines.current, row, text.slice(0, start) + text.slice(end));
        commit(enter(cut, row, start), start);
      } else if (key === 'backspace' && collapsed && start === 0) {
        e.preventDefault();
        const edit = backspace(lines.current, row);
        if (edit) commit(edit, start);
      } else if (key === 'delete' && collapsed && start === text.length) {
        e.preventDefault();
        const edit = forwardDelete(lines.current, row);
        if (edit) apply(edit, start);
      } else if (key === 'tab' && infoOf(row)?.kind === 'table') {
        e.preventDefault();
        const edit = tableTab(lines.current, row, start, e.shiftKey);
        if (edit) commit(edit, start);
      } else if (key === 'tab') {
        const edit = shiftItem(lines.current, row, start, e.shiftKey);
        if (edit) {
          e.preventDefault();
          apply(edit, start);
        } else if (infoOf(row)?.kind === 'code') {
          e.preventDefault();
          document.execCommand('insertText', false, '  ');
        }
      } else if (
        collapsed &&
        key === 'arrowup' &&
        row > 0 &&
        el.current &&
        onEdgeLine(el.current, 'first')
      ) {
        move(row - 1, Math.min(start, lines.current[row - 1]?.length ?? 0));
      } else if (
        collapsed &&
        key === 'arrowdown' &&
        row < lines.current.length - 1 &&
        el.current &&
        onEdgeLine(el.current, 'last')
      ) {
        move(row + 1, Math.min(start, lines.current[row + 1]?.length ?? 0));
      } else if (collapsed && key === 'arrowleft' && start === 0 && row > 0) {
        move(row - 1, lines.current[row - 1]?.length ?? 0);
      } else if (
        collapsed &&
        key === 'arrowright' &&
        start === text.length &&
        row < lines.current.length - 1
      ) {
        move(row + 1, 0);
      }
    },
    [activate],
  );

  const infoOf = (row: number) => classify(lines.current)[row];

  const onInput = useCallback(() => {
    const e = el.current;
    if (!e) return;
    const row = active.current;
    const { start } = caret();
    history.current.record(snapshot(start), true);
    const text = readText(e);
    lines.current = replaceAt(lines.current, row, text);
    if (text.includes('\n')) show(splitBroken(lines.current, row, start));
    else {
      render();
      notify.current(read());
    }
  }, [read]);

  const onPaste = useCallback((e: React.ClipboardEvent<HTMLElement>) => {
    const pasted = e.clipboardData.getData('text/plain');
    if (!/[\r\n]/.test(pasted)) return;
    e.preventDefault();
    sync();
    const { start, end } = caret();
    const grid = pasted.includes('\t')
      ? pasteTable(lines.current, active.current, start, end, pasted)
      : null;
    if (grid) return apply(grid, start);
    apply(pasteLines(lines.current, active.current, start, end, pasted), start);
  }, []);

  const onBlur = useCallback((e: React.FocusEvent<HTMLElement>) => {
    const to = e.relatedTarget;
    if (pending.current !== null || !document.hasFocus()) return;
    if (to instanceof Node && e.currentTarget.closest('.prose')?.contains(to)) return;
    sync();
    active.current = -1;
    render();
  }, []);

  const toggle = useCallback(
    (row: number) => {
      sync();
      history.current.record(snapshot(0), false);
      lines.current = toggleTask(lines.current, row);
      render();
      notify.current(read());
    },
    [read],
  );

  const focusEnd = useCallback(() => {
    const last = lines.current.length - 1;
    activate(last, lines.current[last]?.length ?? 0);
  }, [activate]);

  const infos = useMemo(() => classify(lines.current), [lines.current]);
  const blockOfActive = infos[active.current]?.block ?? -1;
  const edges = useMemo(() => codeEdges(infos, blockOfActive), [infos, blockOfActive]);

  useLayoutEffect(() => {
    const e = el.current;
    const row = active.current;
    if (pending.current !== null && e && row >= 0) {
      const text = lines.current[row] ?? '';
      if (e.textContent !== text) e.textContent = text;
      focusRow(e, pending.current);
      pending.current = null;
    }
    const info = infos[row];
    if (e && info && info.kind !== 'code')
      paintSyntax(e, info.kind === 'fence' ? -1 : info.marker, info.kind === 'table');
    else clearSyntax();
  });

  useLayoutEffect(() => clearSyntax, []);

  const edit = useMemo<EditHandlers>(
    () => ({ ref: (node) => void (el.current = node), onKeyDown, onInput, onPaste, onBlur }),
    [onKeyDown, onInput, onPaste, onBlur],
  );

  return {
    lines: lines.current,
    infos,
    edges,
    active: active.current,
    edit,
    activate,
    toggle,
    focusEnd,
    read,
  };
}
