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
import { cellColumn, cellValue, setCell } from '../../lib/mdTable';
import { spotAt } from './docCell';
import { readText, replaceAt } from './lineText';
import { useDocReplace } from './useDocReplace';
import { useTableKeys } from './useTableKeys';
import { pasteTable } from './docTable';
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
  /** The cell being edited when the active line is a table row, else -1. */
  cell: number;
  /** First line of the table selected for deletion, or -1. */
  selected: number;
  deselect: () => void;
  edit: EditHandlers;
  activate: (row: number, col: number) => void;
  toggle: (row: number) => void;
  /** The caret goes to the end of the last line. */
  focusEnd: () => void;
  read: () => string;
  /** Puts text in without announcing a change (a resolved sync conflict). */
  replace: (body: string) => void;
}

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
  const first = startActive ? spotAt(lines.current, 0, lines.current[0]?.length ?? 0) : null;
  const cell = useRef(first?.cell ?? -1);
  const sel = useRef(-1);
  const pending = useRef<number | null>(first ? first.offset : null);
  const [, render] = useReducer((n: number) => n + 1, 0);
  const el = useRef<HTMLElement | null>(null);
  const history = useRef(new History());
  const notify = useRef(onChange);
  notify.current = onChange;

  const read = useCallback(() => lines.current.join('\n'), []);
  const caret = () => (el.current ? selectionIn(el.current) : { start: 0, end: 0 });

  const sync = () => {
    const e = el.current;
    if (!e || active.current < 0) return;
    const row = active.current;
    const text = readText(e);
    const line = cell.current >= 0 ? setCell(lines.current[row] ?? '', cell.current, text) : text;
    lines.current = replaceAt(lines.current, row, line);
  };
  /** `col` is a caret offset in the editable element: in a cell, relative to the cell. */
  const snapshot = (col: number): Snapshot => {
    const line = lines.current[active.current] ?? '';
    const at = cell.current >= 0 ? cellColumn(line, cell.current, col) : col;
    return { lines: lines.current, row: active.current, col: at };
  };
  const place = (row: number, col: number) => {
    const spot = spotAt(lines.current, row, col);
    sel.current = -1;
    active.current = spot.row;
    cell.current = spot.cell;
    pending.current = spot.offset;
  };
  const show = (to: Snapshot | Edit) => {
    lines.current = to.lines;
    place(to.row, to.col);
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

  const tableKeys = useTableKeys({ lines, active, cell, sel, el, commit, apply, render });
  const replace = useDocReplace({ lines, active, cell, sel, pending, history, render });

  const activate = useCallback((row: number, col: number) => {
    sync();
    place(row, col);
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
      if (tableKeys.onKey(e, key, start, collapsed)) return;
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
    sel.current = -1;
    history.current.record(snapshot(start), true);
    const text = readText(e);
    if (cell.current >= 0) sync();
    else {
      lines.current = replaceAt(lines.current, row, text);
      if (text.includes('\n')) return show(splitBroken(lines.current, row, start));
    }
    render();
    notify.current(read());
  }, [read]);

  const onPaste = useCallback((e: React.ClipboardEvent<HTMLElement>) => {
    const pasted = e.clipboardData.getData('text/plain');
    if (!/[\r\n]/.test(pasted)) return;
    e.preventDefault();
    if (cell.current >= 0) {
      document.execCommand('insertText', false, pasted.trim().split(/\s*[\r\n]+\s*/).join(' '));
      return;
    }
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
    cell.current = -1;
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
      const text =
        cell.current >= 0 ? cellValue(lines.current[row] ?? '', cell.current) : (lines.current[row] ?? '');
      if (e.textContent !== text) e.textContent = text;
      focusRow(e, pending.current);
      pending.current = null;
    }
    const info = infos[row];
    if (e && info && info.kind !== 'code')
      paintSyntax(e, info.kind === 'fence' ? -1 : info.marker);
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
    cell: cell.current,
    selected: sel.current,
    deselect: tableKeys.deselect,
    edit,
    activate,
    toggle,
    focusEnd,
    read,
    replace,
  };
}
