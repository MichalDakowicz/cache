import { useEffect, useRef, type RefObject } from 'react';
import type { InFolder } from '@cache/core';
import { dropPlan } from '../../lib/dropPlan';
import { attachDrag, type DragItem } from '../../lib/pointerDrag';
import { workspaceSnapshot } from '../workspaces/workspaceSnapshot';
import { folderSnapshot } from './folderSnapshot';
import { moveItemTo } from './folderWork';

/**
 * Cards of `root` can be dragged onto a folder pill, the switcher or a crumb above. `find` says
 * where a card's note or doc sits now, so a target that would change nothing stays out of it.
 * The keyboard way is each card's Move to… menu.
 */
export function useFolderDrag(
  root: RefObject<HTMLElement | null>,
  find: (item: DragItem) => InFolder | undefined,
): void {
  const lookup = useRef(find);
  useEffect(() => {
    lookup.current = find;
  });
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const plan = (item: DragItem, target: Parameters<typeof dropPlan>[1]) => {
      const placed = lookup.current(item);
      return placed && dropPlan(placed, target, workspaceSnapshot().all, folderSnapshot());
    };
    return attachDrag({
      root: el,
      canDrop: (item, target) => !!plan(item, target),
      onDrop: (item, target) => {
        const move = plan(item, target);
        if (move) void moveItemTo(item.table, item.id, move.to, move.name);
      },
    });
  }, [root]);
}
