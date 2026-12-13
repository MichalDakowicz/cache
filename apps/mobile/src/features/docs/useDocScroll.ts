import { useEffect, useRef, type RefObject } from 'react';
import type { FlatList, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { blockOfRow, type DocBlock } from '../../lib/docBlocks';
import { revealOffset } from '../../lib/docReveal';

/** Anything drawn that can say where it is on screen (a cell's input). */
export interface Measurable {
  measureInWindow: (then: (x: number, y: number, w: number, h: number) => void) => void;
}

const TRIES = 3;
const RETRY_MS = 80;

/**
 * Scrolling the doc list to a line (the outline, a caret line out of sight) and revealing a table
 * cell. A scroll to a block not drawn yet is retried a few times, each time finding the line in
 * the blocks as they are then, so a doc that sync made shorter never asks for a missing index.
 */
export function useDocScroll(list: RefObject<FlatList<DocBlock> | null>, blocks: DocBlock[]) {
  const current = useRef(blocks);
  current.current = blocks;
  const pending = useRef<{ row: number; at: number; tries: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const offset = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  const attempt = () => {
    const p = pending.current;
    const index = p ? blockOfRow(current.current, p.row) : -1;
    if (!p || index < 0) {
      pending.current = null;
      return;
    }
    list.current?.scrollToIndex({ index, viewPosition: p.at, animated: false });
  };

  /** Drops a pending retry, unless it is for `keep` (the user scrolled, or the caret went elsewhere). */
  const cancel = (keep = -1) => {
    if (pending.current?.row === keep) return;
    clearTimeout(timer.current);
    pending.current = null;
  };

  return {
    cancel,
    toRow: (row: number, at: number) => {
      clearTimeout(timer.current);
      pending.current = { row, at, tries: 0 };
      attempt();
    },
    onFailed: (info: { index: number; averageItemLength: number }) => {
      const p = pending.current;
      clearTimeout(timer.current);
      if (!p || p.tries >= TRIES) {
        pending.current = null;
        return;
      }
      p.tries++;
      list.current?.scrollToOffset({
        offset: info.averageItemLength * info.index,
        animated: false,
      });
      timer.current = setTimeout(attempt, RETRY_MS);
    },
    reveal: (node: Measurable | null) => {
      const host = list.current?.getNativeScrollRef() as Measurable | null | undefined;
      if (!node || !host) return;
      host.measureInWindow((_x, top, _w, height) =>
        node.measureInWindow((_x2, y, _w2, h) => {
          const next = revealOffset(offset.current, top, height, y, h);
          if (next !== null) list.current?.scrollToOffset({ offset: next, animated: false });
        }),
      );
    },
    onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      offset.current = e.nativeEvent.contentOffset.y;
    },
  };
}
