import { useCallback, useEffect, useRef, type MutableRefObject, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { pasteTable } from './docTable';
import { enter, type Edit } from './docEdit';
import type { History } from './docHistory';
import { deleteSpan, insertText, spanText, spansLines, type Span } from './docSpan';
import { anchorInEdit, domPoint, selectedSpan } from './docSpanDom';
import { formatMarker } from './docFormat';
import { caretAtPoint } from './rowPoint';
import { isSelectAll, isShortcut, typesChar } from '../../lib/typedKey';

interface Ctx {
  prose: RefObject<HTMLElement | null>;
  lines: MutableRefObject<string[]>;
  history: MutableRefObject<History>;
  /** The line being edited stops being edited, and is shown as it reads. */
  rest: () => void;
  /** Puts an edit's lines in, with the caret where it says. */
  show: (edit: Edit) => void;
  activate: (row: number, col: number) => void;
  /** Edits the line and selects the columns `from` to `to` of it. */
  select: (row: number, from: number, to: number) => void;
}

/**
 * True when a menu, a field or another focused control owns the keys. Copy and cut ignore an open
 * menu: its Copy and Cut items run them while it is still showing.
 */
function busy(prose: HTMLElement, menuOk: boolean): boolean {
  if (document.querySelector(menuOk ? '.lock-gate' : '.ctx.show, .lock-gate')) return true;
  const at = document.activeElement;
  if (!at || at === document.body) return false;
  if (menuOk && at.closest('.ctx')) return false; // a menu opened from the keyboard holds the focus
  return !prose.contains(at) || at.closest('input, textarea, [contenteditable]') !== null;
}

/**
 * Selecting across lines. Pressing on a line does not start editing it: the browser selects the
 * shown text as it likes, across any lines. When the mouse is up, a click starts editing where it
 * landed, a selection inside one line starts editing with it selected, and a selection across
 * lines stays as it is. While it stays, copy, cut, paste, typing, Enter, Delete and Backspace act
 * on the markdown of the whole span, since no line is editable then.
 */
export function useDocSpan(ctx: Ctx): {
  press: (row: number, col: number | null) => void;
  /** Stops editing and selects the whole doc, held like a drag across lines. */
  all: () => void;
} {
  const c = useRef(ctx);
  c.current = ctx;

  const live = useCallback((menuOk = false): Span | null => {
    const prose = c.current.prose.current;
    if (!prose || busy(prose, menuOk)) return null;
    if (prose.querySelector('.ed')) return null; // an edited line holds the selection to itself
    const span = selectedSpan(prose, c.current.lines.current);
    return span && spansLines(span) ? span : null;
  }, []);

  /** Replaces the span: one undo step. `then` turns the lines without it into the final edit. */
  const replace = useCallback(
    (span: Span, then?: (cut: Edit) => Edit, typing = false) => {
      const { lines, history, show } = c.current;
      const cut = deleteSpan(lines.current, span);
      history.current.record({ lines: lines.current, row: span.from.row, col: span.from.col }, false);
      if (typing) history.current.typed();
      // committed now: a typed key then lands in the line that is being edited
      flushSync(() => show(then ? then(cut) : cut));
    },
    [],
  );

  /** Stops editing and selects every line. */
  const all = useCallback(() => {
    const prose = c.current.prose.current;
    if (!prose) return;
    flushSync(c.current.rest);
    getSelection()?.setBaseAndExtent(prose, 0, prose, prose.childNodes.length);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      const span = live();
      if (!span) return;
      const arrow = /^Arrow(Left|Up|Right|Down)$/.exec(e.key);
      if (isShortcut(e)) {
        // no line is editable, so the browser's own Ctrl+B / Ctrl+E would act on the page
        // and its next Ctrl+A would take in the whole page
        if (formatMarker(e) || isSelectAll(e)) e.preventDefault();
        if (isSelectAll(e)) all();
        return;
      }
      if (e.key === 'Process' || e.key === 'Dead') {
        // an IME or dead key starts on the merged line, which takes the focus when the span is gone
        replace(span, undefined, true);
      } else if (arrow && !e.shiftKey) {
        e.preventDefault();
        const to = arrow[1] === 'Left' || arrow[1] === 'Up' ? span.from : span.to;
        c.current.activate(to.row, to.col);
      } else if (e.key === 'Escape') {
        e.preventDefault(); // the screen's own Escape waits for the next press
        getSelection()?.removeAllRanges();
      } else if (e.key === 'Tab') e.preventDefault();
      else if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        replace(span);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        replace(span, (cut) => enter(cut.lines, cut.row, cut.col));
      } else if (typesChar(e)) {
        e.preventDefault();
        replace(span, (cut) => insertText(cut, e.key), true);
      }
    };
    const onCopy = (e: ClipboardEvent) => {
      const span = live(true);
      if (!span || !e.clipboardData) return;
      e.preventDefault();
      e.clipboardData.setData('text/plain', spanText(c.current.lines.current, span));
    };
    const onCut = (e: ClipboardEvent) => {
      const span = live(true);
      if (!span) return;
      onCopy(e);
      replace(span);
    };
    const onPaste = (e: ClipboardEvent) => {
      const span = live();
      const pasted = e.clipboardData?.getData('text/plain');
      if (!span || !pasted) return;
      e.preventDefault();
      replace(span, (cut) => {
        const grid = pasted.includes('\t')
          ? pasteTable(cut.lines, cut.row, cut.col, cut.col, pasted)
          : null;
        return grid ?? insertText(cut, pasted);
      });
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('copy', onCopy, true);
    document.addEventListener('cut', onCut, true);
    document.addEventListener('paste', onPaste, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('copy', onCopy, true);
      document.removeEventListener('cut', onCut, true);
      document.removeEventListener('paste', onPaste, true);
    };
  }, [live, replace, all]);

  /**
   * A mouse press on a line, `col` being where in its raw text (null: on the line being edited,
   * which the browser handles until the drag leaves it).
   */
  const stop = useRef(() => {});
  const press = useCallback((row: number, col: number | null) => {
    stop.current();
    // a press on selected text would otherwise keep the selection (and drag it)
    if (col !== null) getSelection()?.removeAllRanges();
    let anchor = col === null ? null : { row, col };
    let left = false;

    const move = (e: MouseEvent) => {
      const prose = c.current.prose.current;
      if (!(e.buttons & 1)) return up(); // the button went up where no mouseup reached us
      if (!prose || col !== null) return;
      if (!left) {
        // a line being edited holds the drag to itself; once it leaves, the line is shown instead
        const ed = prose.querySelector<HTMLElement>('.ed');
        const box = ed?.getBoundingClientRect();
        if (!ed || !box || (e.clientY >= box.top && e.clientY <= box.bottom)) return;
        anchor = anchorInEdit(ed);
        if (!anchor) return;
        left = true;
        flushSync(c.current.rest);
      }
      const at = caretAtPoint(e.clientX, e.clientY);
      if (!at || !anchor) return;
      const [node, offset] = domPoint(prose, anchor);
      getSelection()?.setBaseAndExtent(node, offset, at.node, at.offset);
      e.preventDefault();
    };

    const up = () => {
      stop.current();
      const prose = c.current.prose.current;
      if (!prose) return;
      const span = selectedSpan(prose, c.current.lines.current, left ? anchor : null);
      if (!span) {
        if (anchor && (col !== null || left)) c.current.activate(anchor.row, anchor.col);
      } else if (!spansLines(span) && (col !== null || left)) {
        c.current.select(span.from.row, span.from.col, span.to.col);
      }
    };

    stop.current = () => {
      document.removeEventListener('mousemove', move, true);
      document.removeEventListener('mouseup', up, true);
      window.removeEventListener('blur', up);
      stop.current = () => {};
    };
    document.addEventListener('mousemove', move, true);
    document.addEventListener('mouseup', up, true);
    window.addEventListener('blur', up);
  }, []);

  useEffect(() => () => stop.current(), []);

  return { press, all };
}
