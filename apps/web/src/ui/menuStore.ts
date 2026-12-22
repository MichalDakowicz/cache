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
      /** A tree row: 1 and up indent it. `count` shows where the keys go; `current` dims it and does nothing. */
      level?: number | undefined;
      count?: number | undefined;
      current?: boolean | undefined;
      /** A radio row: its icon shows only when true. */
      checked?: boolean | undefined;
      disabled?: boolean | undefined;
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
  /** The screen the menu belongs to, so that screen's lock can close it and no other's. */
  owner?: string | undefined;
  /** False keeps focus (and so the selection) where it was; the menu is then driven by the mouse. */
  focus: boolean;
}

let state: MenuState | null = null;
const listeners = new Set<() => void>();

function set(next: MenuState | null): void {
  state = next;
  listeners.forEach((listener) => listener());
}

/** Owner of the vault's menus (its data-ctx kind): locking secrets closes these and no others. */
export const VAULT_MENU = 'login';

/** Owner of the envs' menus (a key line, the file's More): locking secrets closes these too. */
export const ENV_MENU = 'env';

/** Owners of the menus on deleted logins and env files, whose titles are secret too. */
export const TRASHED_LOGIN_MENU = 'trashed-login';
export const TRASHED_ENV_MENU = 'trashed-env';

/** How long a closed menu keeps its items: the fade-out draws them. */
const FADE_MS = 200;
let wipe: ReturnType<typeof setTimeout> | undefined;

export function openContextMenu(
  items: MenuItem[],
  x: number,
  y: number,
  owner?: string,
  focus = true,
): void {
  clearTimeout(wipe);
  set({ id: (state?.id ?? 0) + 1, items, x, y, open: true, owner, focus });
}

/** Hides the menu, then lets go of its items, whose closures can hold on to what they act on. */
export function closeContextMenu(): void {
  if (!state?.open) return;
  const { id } = state;
  set({ ...state, open: false });
  clearTimeout(wipe);
  wipe = setTimeout(() => {
    if (state && state.id === id && !state.open) set({ ...state, items: [] });
  }, FADE_MS);
}

/** Closes the open menu only when it belongs to `owner`; its items go at once. */
export function closeOwnedMenu(owner: string): void {
  if (!state || state.owner !== owner) return;
  clearTimeout(wipe);
  set({ ...state, items: [], open: false });
}

/** Where the menu opened: a submenu that replaces it opens in the same place. */
export const contextMenuAt = (): { x: number; y: number } | null =>
  state && { x: state.x, y: state.y };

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

export function menuForTarget(target: Element): { items: MenuItem[]; owner: string } | null {
  const marked = target.closest<HTMLElement>('[data-ctx]');
  const kind = marked?.dataset.ctx;
  const build = kind ? builders.get(kind) : undefined;
  return marked && kind && build ? { items: build(marked), owner: kind } : null;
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

/** The menu as it is now, for code that is not a component. */
export const menuSnapshot = (): MenuState | null => state;
