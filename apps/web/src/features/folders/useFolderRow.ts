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
import {
  openContextMenu,
  registerContextMenu,
  useContextMenu,
  type MenuItem,
} from '../../ui/menuStore';
import { openWorkspaceSheet, useWorkspaceSheet } from '../workspaces/workspaceSheetStore';
import { askDeleteFolder } from './folderWork';

const STEP: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };

/**
 * The pill row as one toolbar: one Tab stop that arrows, Home and End move along, F2 and Delete
 * on a pill, Shift+F10 or the menu key opens its menu, and Escape from the menu or a sheet lands
 * back on the pill. The fade at the end shows only while there is more to scroll to.
 */
export function useFolderRow(level: Folder[]) {
  const row = useRef<HTMLDivElement>(null);
  const [stopId, setStopId] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const menu = useContextMenu();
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

  // the pill a menu, sheet or delete came from, and where it sat: focus comes back to it, or to
  // the pill that took its place, or to the switcher
  const origin = useRef<{ id: string; at: number } | null>(null);
  const from = (el: HTMLElement) => {
    origin.current = { id: el.dataset.foldId ?? '', at: pills().indexOf(el) };
    return el;
  };
  const rename = (el: HTMLElement) => {
    const id = from(el).dataset.foldId ?? '';
    el.focus();
    openWorkspaceSheet({ kind: 'folder-rename', id });
  };
  const remove = (el: HTMLElement) => {
    const id = from(el).dataset.foldId ?? '';
    el.focus();
    void askDeleteFolder(id);
  };
  const menuOf = (el: HTMLElement): MenuItem[] => {
    const f = level.find((x) => x.id === el.dataset.foldId);
    return f
      ? folderMenu(
          f,
          () => rename(el),
          () => remove(el),
        )
      : [];
  };
  useEffect(
    () =>
      registerContextMenu('fold', (el) => {
        from(el);
        return menuOf(el);
      }),
    [level],
  );

  // after the menu fades or the folder goes, a lost focus lands back on the pill that started it
  const sheet = useWorkspaceSheet();
  useEffect(() => {
    const o = origin.current;
    const a = document.activeElement;
    const lost = !a || a === document.body || a.closest('.ctx') !== null;
    if (!o || menu?.open || sheet !== null) return;
    // nothing is open any more: the origin is spent, whether or not focus needed bringing back
    origin.current = null;
    if (!lost) return;
    const all = pills();
    const target =
      all.find((p) => p.dataset.foldId === o.id) ??
      all[Math.min(o.at, all.length - 1)] ??
      document.querySelector<HTMLElement>('.ws-btn');
    target?.focus();
  }, [menu?.open, sheet, level]);
  useEffect(() => {
    const forget = () => (origin.current = null);
    document.addEventListener('pointerdown', forget, true);
    return () => document.removeEventListener('pointerdown', forget, true);
  }, []);

  const onKeyDown = (e: KeyboardEvent) => {
    const all = pills();
    const at = all.indexOf(document.activeElement as HTMLElement);
    const here = all[at];
    // what a pill handles stays with the pill: a note under the pointer must not act on it too
    const handled = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    // the click that follows opens the folder and takes the pill away: focus stays in the row
    if (here && (e.key === 'Enter' || e.key === ' ')) return void from(here);
    if (here && e.key === 'F2') {
      handled();
      return rename(here);
    }
    if (here && e.key === 'Delete') {
      handled();
      return remove(here);
    }
    if (here && (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey))) {
      handled();
      const r = here.getBoundingClientRect();
      from(here);
      openContextMenu(menuOf(here), r.left + 40, r.top + 20, 'fold');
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
    handled();
    all[to]?.focus();
    all[to]?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  };

  return { row, stop, setStop: setStopId, more, measure, onKeyDown };
}
