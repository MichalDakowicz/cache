import { useMemo, useRef, type MutableRefObject, type RefObject } from 'react';
import { splitImages, type ImageFrame } from '@cache/core';
import { caretRow } from '../sync/caretRow';
import type { Edit } from './docEdit';
import type { History, Snapshot } from './docHistory';
import { insertImageLines } from './docImageInsert';
import type { Spot } from './docSpan';
import { spotOf } from './docSpanDom';
import { caretAtPoint } from './rowPoint';
import { cellColumn } from '../../lib/mdTable';

interface Ctx {
  lines: MutableRefObject<string[]>;
  frame: MutableRefObject<ImageFrame>;
  active: MutableRefObject<number>;
  cell: MutableRefObject<number>;
  history: MutableRefObject<History>;
  prose: RefObject<HTMLElement>;
  sync: () => void;
  snapshot: (col: number) => Snapshot;
  show: (to: Snapshot | Edit) => void;
  caret: () => number;
}

/** The same, as functions that stay put across renders. */
export function useDocImageOps(ctx: Ctx): ReturnType<typeof docImageOps> {
  const latest = useRef(ctx);
  latest.current = ctx;
  return useMemo(() => {
    const now = () => docImageOps(latest.current);
    return {
      swap: (body) => now().swap(body),
      insert: (add, at) => now().insert(add, at),
      spot: (point) => now().spot(point),
      undo: (redo) => now().undo(redo),
    };
  }, []);
}

/** What images do to the editor's text: each is one undo step, header and attachments included. */
export function docImageOps(c: Ctx) {
  const record = () => {
    c.sync();
    c.history.current.record(c.snapshot(c.caret()), false);
  };
  return {
    swap(body: string) {
      record();
      // the caret stays where it is; a caption saved as focus leaves must not pull focus back
      const col = c.snapshot(c.caret()).col;
      const before = c.lines.current;
      const figure = c.prose.current?.querySelector(`[data-row="${c.active.current}"] .img`);
      const left = !!figure && document.activeElement !== figure;
      const frame = splitImages(body);
      const lines = frame.text.split('\n');
      const row = left ? -1 : c.active.current;
      const next = row < 0 ? -1 : Math.min(caretRow(before, lines, row), lines.length - 1);
      const at = next < 0 ? 0 : Math.min(col, lines[next]!.length);
      c.show({ lines, row: next, col: at, head: frame.head, attach: frame.attach });
    },
    insert(add: string[], at: Spot | null) {
      record();
      c.show(insertImageLines(c.lines.current, at, add));
    },
    spot(point?: { x: number; y: number }): Spot | null {
      if (point) {
        const hit = caretAtPoint(point.x, point.y);
        const prose = c.prose.current;
        return hit && prose ? spotOf(prose, c.lines.current, hit.node, hit.offset, 'end') : null;
      }
      const row = c.active.current;
      if (row < 0) return null;
      const col = c.caret();
      const line = c.lines.current[row] ?? '';
      return { row, col: c.cell.current >= 0 ? cellColumn(line, c.cell.current, col) : col };
    },
    undo(redo: boolean) {
      c.sync();
      const now = c.snapshot(c.caret());
      const to = redo ? c.history.current.redo(now) : c.history.current.undo(now);
      if (to) c.show(to);
    },
  };
}
