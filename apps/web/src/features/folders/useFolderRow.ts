import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import type { Folder } from '@cache/core';
import { folderMenu } from '../../lib/folderMenus';
import { openContextMenu, registerContextMenu, useContextMenu } from '../../ui/menuStore';
import { openWorkspaceSheet } from '../workspaces/workspaceSheetStore';
import { askDeleteFolder } from './folderWork';

const STEP: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };

/**
 * The pill row as one toolbar: one Tab stop that arrows, Home and End move along, F2 and Delete
 * on a pill, Shift+F10 or the menu key opens its menu, and Escape from the menu lands back on the
 * pill. The fade at the end shows only while there is more to scroll to.
 */
export function useFolderRow(level: Folder[]) {
  const row = useRef<HTMLDivElement>(null);
  const [stopId, setStopId] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const menu = useContextMenu();
  const menuPill = useRef<HTMLElement | null>(null);
  const stop = level.some((f) => f.id === stopId) ? stopId : (level[0]?.id ?? null);

  const pills = () => [...(row.current?.querySelectorAll<HTMLElement>('.fold') ?? [])];
  const measure = useCallback(() => {
    const el = row.current;
    if (el) setMore(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
  }, []);
  useLayoutEffect(measure, [measure, level]);
  useEffect(() => {
    const el = row.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [measure]);

  const rename = (id: string) => openWorkspaceSheet({ kind: 'folder-rename', id });
  const remove = (id: string) => void askDeleteFolder(id);
  useEffect(
    () =>
      registerContextMenu('fold', (el) => {
        menuPill.current = el;
        const f = level.find((x) => x.id === el.dataset.foldId);
        return f
          ? folderMenu(
              f,
              () => rename(f.id),
              () => remove(f.id),
            )
          : [];
      }),
    [level],
  );

  // Escape in the menu lands back on its pill, not on the page behind it
  useEffect(() => {
    const pill = menuPill.current;
    if (menu?.open || !pill) return;
    menuPill.current = null;
    if ((!document.activeElement || document.activeElement === document.body) && pill.isConnected) {
      pill.focus();
    }
  }, [menu?.open]);

  const onKeyDown = (e: KeyboardEvent) => {
    const all = pills();
    const at = all.indexOf(document.activeElement as HTMLElement);
    const here = all[at];
    const id = here?.dataset.foldId ?? '';
    if (here && e.key === 'F2') {
      e.preventDefault();
      return rename(id);
    }
    if (here && e.key === 'Delete') {
      e.preventDefault();
      return remove(id);
    }
    if (here && (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey))) {
      e.preventDefault();
      const f = level.find((x) => x.id === id);
      const r = here.getBoundingClientRect();
      menuPill.current = here;
      if (f) {
        openContextMenu(
          folderMenu(
            f,
            () => rename(id),
            () => remove(id),
          ),
          r.left + 40,
          r.top + 20,
          'fold',
        );
      }
      return;
    }
    const to =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? all.length - 1
          : e.key in STEP
            ? Math.min(all.length - 1, Math.max(0, at + (STEP[e.key] ?? 0)))
            : -1;
    if (to < 0) return;
    e.preventDefault();
    all[to]?.focus();
    all[to]?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  };

  return { row, stop, setStop: setStopId, more, measure, onKeyDown };
}
