import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { bodyBlocks, rowSpan } from '@cache/core';
import { overSheetOpen } from '../../lib/overlays';
import { keepsSelection, isPrimary } from '../../lib/primaryButton';
import { isSelectAll, isShortcut, typesChar } from '../../lib/typedKey';
import { caretAtPoint } from '../docs/rowPoint';
import { selectInRow } from './rowCaret';
import { selectedRowSpan } from './rowSpanDom';

interface Ctx {
  box: RefObject<HTMLElement | null>;
  rows: () => bodyBlocks.Row[];
  commit: (edit: bodyBlocks.Edit) => void;
  newId: bodyBlocks.NewId;
  /** The caret goes to a character of a row. */
  place: (row: number, offset: number) => void;
  /** A span was replaced: `before` are the rows it was taken from. */
  replaced: (before: bodyBlocks.Row[], caret: bodyBlocks.Focus) => void;
}

const isSpan = (s: rowSpan.RowSpan | null): s is rowSpan.RowSpan =>
  s !== null && s.from.index !== s.to.index;

/**
 * Selecting across rows. Each row is its own editable element and the browser holds a drag that
 * starts in one to that one. So once a drag leaves its row, the rows stop being editable and the
 * drag selects plain text. A selection inside one row, or none, gives the editing back; one across
 * rows stays, and copy, cut, paste, typing, Enter, Delete and Backspace act on the whole span
 * (the caret then goes to where it started) until the next mouse press or a caret key.
 */
export function useRowSpan(ctx: Ctx): {
  press: (e: React.MouseEvent) => void;
  /** Selects every row, held like a drag across them. */
  all: () => void;
  /** Ends a drag and a held span: the rows are editable again (the rows were swapped or changed). */
  release: () => void;
} {
  const c = useRef(ctx);
  c.current = ctx;
  const frozen = useRef(false);
  const stopDrag = useRef(() => {});
  const stopKeys = useRef(() => {});

  const hosts = () => c.current.box.current?.querySelectorAll<HTMLElement>('.rt') ?? [];
  const freeze = (on: boolean) =>
    hosts().forEach((h) => (h.contentEditable = on ? 'false' : 'plaintext-only'));
  const thaw = useCallback(() => {
    stopKeys.current();
    if (frozen.current) freeze(false);
    frozen.current = false;
  }, []);

  const release = useCallback(() => {
    stopDrag.current();
    thaw();
  }, [thaw]);

  const span = () => {
    const box = c.current.box.current;
    const s = box && selectedRowSpan(box, c.current.rows());
    return isSpan(s) ? s : null;
  };

  /** Replaces the span: the rows without it, then `then` applied at the caret. */
  const replace = (s: rowSpan.RowSpan, then?: (cut: bodyBlocks.Edit) => bodyBlocks.Edit) => {
    const before = c.current.rows();
    const cut = rowSpan.deleteRowSpan(before, s);
    thaw();
    // committed now: a typed key or an IME then lands in the row that takes the caret
    flushSync(() => c.current.commit(then ? then(cut) : cut));
    const end = before[s.to.index];
    if (end) c.current.replaced(before, { id: end.id, offset: s.to.col });
  };

  /** Listens for keys while a span stays selected. */
  const hold = () => {
    const at = (cut: bodyBlocks.Edit) => ({
      id: cut.focus?.id ?? 0,
      offset: cut.focus?.offset ?? 0,
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing || overSheetOpen() || document.querySelector('.lock-gate')) return;
      const s = span();
      if (!s) return;
      if (isShortcut(e)) {
        if (!isSelectAll(e)) return;
        e.preventDefault(); // the browser's would take in the whole page
        all();
        return;
      }
      const take = () => {
        e.preventDefault();
        e.stopPropagation(); // a row that is still focused must not act on it too
      };
      const arrow = /^Arrow(Left|Up|Right|Down)$/.exec(e.key);
      if (e.key === 'Process' || e.key === 'Dead') {
        // an IME or dead key starts in the merged row, which takes the focus when the span is gone
        replace(s);
      } else if (arrow && !e.shiftKey) {
        take();
        const to = arrow[1] === 'Left' || arrow[1] === 'Up' ? s.from : s.to;
        thaw();
        c.current.place(to.index, to.col);
      } else if (e.key === 'Escape' && !document.querySelector('.ctx.show')) {
        take(); // the sheet's own Escape waits for the next press
        getSelection()?.removeAllRanges();
        thaw();
      } else if (e.key === 'Tab') take();
      else if (e.key === 'Backspace' || e.key === 'Delete') {
        take();
        replace(s);
      } else if (e.key === 'Enter') {
        take();
        replace(s, (cut) => {
          const { id, offset } = at(cut);
          return bodyBlocks.splitRow(cut.rows, id, offset, offset, c.current.newId);
        });
      } else if (typesChar(e)) {
        take();
        replace(s, (cut) => {
          const { id, offset } = at(cut);
          return bodyBlocks.pasteRows(cut.rows, id, offset, offset, e.key, c.current.newId);
        });
      }
    };
    const onCopy = (e: ClipboardEvent) => {
      const s = span();
      if (!s || !e.clipboardData) return;
      e.preventDefault();
      e.stopPropagation();
      e.clipboardData.setData('text/plain', rowSpan.rowSpanText(c.current.rows(), s));
    };
    const onCut = (e: ClipboardEvent) => {
      const s = span();
      if (!s) return;
      onCopy(e);
      replace(s);
    };
    const onPaste = (e: ClipboardEvent) => {
      const s = span();
      const pasted = e.clipboardData?.getData('text/plain');
      if (!s || !pasted) return;
      e.preventDefault();
      e.stopPropagation();
      replace(s, (cut) => {
        const { id, offset } = at(cut);
        return bodyBlocks.pasteRows(cut.rows, id, offset, offset, pasted, c.current.newId);
      });
    };
    // a press anywhere else ends it; a right-click on the selection keeps it for the menu, and
    // so does a press in the menu, whose Copy and Cut act on it
    const onDown = (e: MouseEvent) => {
      if (keepsSelection(e) || (e.target as Element).closest?.('.ctx')) return;
      getSelection()?.removeAllRanges(); // a press on selected text would otherwise keep it
      thaw();
    };
    // a menu opened from the keyboard takes the focus and keeps the span for its Copy and Cut
    const onFocus = (e: FocusEvent) => {
      const to = e.target as Element;
      if (!c.current.box.current?.contains(to) && !to.closest?.('.ctx')) thaw();
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('copy', onCopy, true);
    document.addEventListener('cut', onCut, true);
    document.addEventListener('paste', onPaste, true);
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('focusin', onFocus, true);
    stopKeys.current = () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('copy', onCopy, true);
      document.removeEventListener('cut', onCut, true);
      document.removeEventListener('paste', onPaste, true);
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('focusin', onFocus, true);
      stopKeys.current = () => {};
    };
  };

  /** A mouse press on a row's text. */
  const press = useCallback(
    (e: React.MouseEvent) => {
      const rt = (e.target as HTMLElement).closest<HTMLElement>('.rt');
      if (!rt || !isPrimary(e) || e.shiftKey || keepsSelection(e)) return;
      thaw();
      stopDrag.current();
      let anchor: { node: Node; offset: number } | null = null;

      const move = (ev: MouseEvent) => {
        if (!(ev.buttons & 1)) return up(); // the button went up where no mouseup reached us
        if (anchor && !anchor.node.isConnected) return release(); // the rows were swapped under it
        if (!anchor) {
          const box = rt.getBoundingClientRect();
          if (ev.clientY >= box.top && ev.clientY <= box.bottom) return; // still inside the row
          const sel = getSelection();
          if (!sel?.anchorNode) return;
          anchor = { node: sel.anchorNode, offset: sel.anchorOffset };
          freeze(true);
          frozen.current = true;
        }
        const at = caretAtPoint(ev.clientX, ev.clientY);
        if (!at) return;
        getSelection()?.setBaseAndExtent(anchor.node, anchor.offset, at.node, at.offset);
        ev.preventDefault(); // the browser would go on selecting from the row it started in
      };

      const up = () => {
        stopDrag.current();
        if (!anchor) return;
        const s = span();
        if (s) return hold();
        const box = c.current.box.current;
        const one = box && selectedRowSpan(box, c.current.rows());
        thaw();
        const el = one && box?.children[one.from.index]?.querySelector<HTMLElement>('.rt');
        if (el && one) selectInRow(el, one.from.col, one.to.col);
      };

      stopDrag.current = () => {
        document.removeEventListener('mousemove', move, true);
        document.removeEventListener('mouseup', up, true);
        window.removeEventListener('blur', up);
        stopDrag.current = () => {};
      };
      document.addEventListener('mousemove', move, true);
      document.addEventListener('mouseup', up, true);
      window.addEventListener('blur', up);
    },
    [thaw, release],
  );

  const all = useCallback(() => {
    const box = c.current.box.current;
    if (!box) return;
    release();
    freeze(true);
    frozen.current = true;
    getSelection()?.setBaseAndExtent(box, 0, box, box.childNodes.length);
    hold();
  }, [release]);

  useEffect(
    () => () => {
      stopDrag.current();
      thaw();
    },
    [thaw],
  );

  return { press, all, release };
}
