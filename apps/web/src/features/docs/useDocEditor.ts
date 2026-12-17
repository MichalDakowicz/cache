import { useCallback, useMemo, useReducer, useRef, useState } from 'react';
import { joinImages, splitImages } from '@cache/core';
import { selectionIn } from '../notes/rowCaret';
import {
  backspace,
  enter,
  forwardDelete,
  shiftItem,
  splitBroken,
  toggleTask,
  type DocEdit,
  cellColumn,
  setCell,
  spotAt,
  classify,
  codeEdges,
} from '@cache/core';
import { arrowTarget } from './docArrows';
import { readText, replaceAt } from './lineText';
import { useDocReplace } from './useDocReplace';
import { useTableKeys } from './useTableKeys';
import { pasteInto } from './docPaste';
import { useDocImageOps } from './docImageOps';
import { History, type Snapshot } from './docHistory';
import { formatKey, tabLine } from './docFormat';
import { useDocCaret } from './useDocCaret';
import { useDocSpan } from './useDocSpan';
import { asksForAll } from '../../lib/typedKey';
import type { DocEditor } from './docEditorTypes';
import type { EditHandlers } from './DocRow';

export type { DocEditor };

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
  // header and attachment lines are drawn outside the editor, which holds only the text
  const [opened] = useState(() => splitImages(initial));
  const frame = useRef(opened);
  const lines = useRef(opened.text.split('\n'));
  const active = useRef(startActive ? 0 : -1);
  const first = startActive ? spotAt(lines.current, 0, lines.current[0]?.length ?? 0) : null;
  const cell = useRef(first?.cell ?? -1);
  const sel = useRef(-1);
  const keep = useRef(0); // length kept selected after a wrapping shortcut
  const pending = useRef<number | null>(first ? first.offset : null);
  const [, render] = useReducer((n: number) => n + 1, 0);
  const el = useRef<HTMLElement | null>(null);
  const prose = useRef<HTMLDivElement>(null);
  const history = useRef(new History());
  const notify = useRef(onChange);
  notify.current = onChange;

  const read = useCallback(
    () => joinImages({ ...frame.current, text: lines.current.join('\n') }),
    [],
  );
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
    const { head, attach } = frame.current;
    return { lines: lines.current, row: active.current, col: at, head, attach };
  };
  const place = (row: number, col: number) => {
    const spot = spotAt(lines.current, row, col);
    sel.current = -1;
    keep.current = 0;
    active.current = spot.row;
    cell.current = spot.cell;
    pending.current = spot.row < 0 ? null : spot.offset;
  };
  const show = (to: Snapshot | DocEdit) => {
    lines.current = to.lines;
    if ('head' in to && to.head && to.attach) {
      frame.current = { ...frame.current, head: to.head, attach: to.attach };
    }
    place(to.row, to.col);
    render();
    notify.current(read());
  };
  /** Records an undo step, then applies a structural edit. Call after sync(). */
  const apply = (edit: DocEdit, col: number) => {
    history.current.record(snapshot(col), false);
    show(edit);
  };

  /** A structural edit; one that changes no text only moves the caret and is not an undo step. */
  const commit = (edit: DocEdit, col: number) => {
    if (edit.lines === lines.current) activate(edit.row, edit.col);
    else apply(edit, col);
  };

  const tableKeys = useTableKeys({ lines, active, cell, sel, el, commit, apply, render });
  const replace = useDocReplace({
    lines,
    frame,
    active,
    cell,
    sel,
    pending,
    history,
    render,
    column: () => {
      sync();
      return snapshot(caret().start).col;
    },
  });

  const activate = useCallback((row: number, col: number) => {
    sync();
    place(row, col);
    render();
  }, []);

  /** Stops editing the line: it shows as it reads (the doc is then only being read). */
  const rest = () => {
    sync();
    active.current = -1;
    cell.current = -1;
  };
  const { press, all } = useDocSpan({
    prose,
    lines,
    history,
    rest: () => {
      rest();
      render();
    },
    show,
    activate,
    select: (row, from, to) => {
      sync();
      place(row, from);
      keep.current = to - from;
      render();
    },
  });

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLElement>) => {
      if (e.nativeEvent.isComposing) return;
      const key = e.key.toLowerCase();
      const row = active.current;
      const { start, end } = caret();
      if ((e.ctrlKey || e.metaKey) && !e.altKey && (key === 'z' || key === 'y')) {
        e.preventDefault();
        images.undo(key === 'y' || e.shiftKey);
        return;
      }
      sync();
      // a one-line doc is all selected already, and a span inside one line takes no keys
      const shown = el.current?.textContent?.length ?? 0;
      if (lines.current.length > 1 && asksForAll(e, { start, end }, shown)) {
        e.preventDefault();
        return all();
      }
      const fmt = formatKey(e, { el, lines, active, cell, sel, start, end, info: infoOf });
      if (fmt) {
        if (fmt.edit) apply(fmt.edit, start);
        keep.current = fmt.len;
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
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
        if (edit) commit(edit, start);
      } else if (key === 'tab') {
        const edit = shiftItem(lines.current, row, start, e.shiftKey);
        if (edit) {
          e.preventDefault();
          apply(edit, start);
        } else if (infoOf(row)?.kind === 'code') {
          e.preventDefault();
          document.execCommand('insertText', false, '  ');
        } else tabLine(e, lines.current, row, infoOf(row), start, end, apply);
      } else if (collapsed) {
        const to = arrowTarget(key, lines.current, row, start, el.current);
        if (to) move(to.row, to.col);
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
    pasteInto(e, { lines, active, cell, sync, caret, apply });
  }, []);

  const onBlur = useCallback((e: React.FocusEvent<HTMLElement>) => {
    const to = e.relatedTarget;
    if (pending.current !== null || !document.hasFocus()) return;
    if (to instanceof Node && e.currentTarget.closest('.prose')?.contains(to)) return;
    rest();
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

  const images = useDocImageOps({
    ...{ lines, frame, active, cell, history, prose },
    ...{ sync, snapshot, show, caret: () => caret().start },
  });

  const focusEnd = useCallback(() => {
    // nothing can be typed after a last image without a line under it
    if (classify(lines.current).at(-1)?.kind === 'image') {
      sync();
      lines.current = [...lines.current, ''];
    }
    const last = lines.current.length - 1;
    activate(last, lines.current[last]?.length ?? 0);
  }, [activate]);

  const infos = useMemo(() => classify(lines.current), [lines.current]);
  const blockOfActive = infos[active.current]?.block ?? -1;
  const edges = useMemo(() => codeEdges(infos, blockOfActive), [infos, blockOfActive]);

  useDocCaret({ lines, active, cell, pending, keep, el, prose }, infos);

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
    prose,
    press,
    activate,
    toggle,
    focusEnd,
    read,
    replace,
    ...images,
  };
}
