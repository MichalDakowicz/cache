import { useSyncExternalStore, type ReactNode } from 'react';
import type { IconName } from './icons';

export type MenuItem =
  | { kind: 'head'; text: string }
  | { kind: 'separator' }
  | {
      kind: 'item';
      icon: IconName;
      label: string;
      keys?: string | undefined;
      danger?: boolean | undefined;
      onSelect: () => void;
    }
  /** Anything that manages its own clicks and keeps the menu open, e.g. the tint row. */
  | { kind: 'custom'; node: ReactNode };

export interface MenuState {
  id: number;
  items: MenuItem[];
  x: number;
  y: number;
  open: boolean;
}

let state: MenuState | null = null;
const listeners = new Set<() => void>();

function set(next: MenuState | null): void {
  state = next;
  listeners.forEach((listener) => listener());
}

export function openContextMenu(items: MenuItem[], x: number, y: number): void {
  set({ id: (state?.id ?? 0) + 1, items, x, y, open: true });
}

export function closeContextMenu(): void {
  if (state?.open) set({ ...state, open: false });
}

export function isContextMenuOpen(): boolean {
  return state?.open ?? false;
}

export function useContextMenu(): MenuState | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => state,
  );
}

/* Screens register a builder per target kind and mark elements with data-ctx="<kind>". */
type Builder = (element: HTMLElement) => MenuItem[];
const builders = new Map<string, Builder>();

export function registerContextMenu(kind: string, build: Builder): () => void {
  builders.set(kind, build);
  return () => {
    if (builders.get(kind) === build) builders.delete(kind);
  };
}

export function menuForTarget(target: Element): MenuItem[] | null {
  const marked = target.closest<HTMLElement>('[data-ctx]');
  const build = marked?.dataset.ctx ? builders.get(marked.dataset.ctx) : undefined;
  return marked && build ? build(marked) : null;
}

export function item(
  icon: IconName,
  label: string,
  keys: string | undefined,
  onSelect: () => void,
  danger = false,
): MenuItem {
  return { kind: 'item', icon, label, keys, danger, onSelect };
}
