import { useSyncExternalStore } from 'react';
import { anchorOf, type PopAlign, type PopAnchor } from './popPlacement';

/** `model`, `save`, `outline` and `workspace` are other screens' popovers, which borrow this machinery. */
export type VaultPopKind = 'generate' | 'history' | 'model' | 'outline' | 'save' | 'workspace';
/** `save` writes the new password to the login; `draft` only fills the edit form. */
export type VaultPopPurpose = 'save' | 'draft';

/** What opens a popover. Ids and a callback only: never a password. */
export interface VaultPopRequest {
  kind: VaultPopKind;
  purpose: VaultPopPurpose;
  itemId: string | null;
  /** Default 'right': the popover ends where its trigger ends. */
  align?: PopAlign | undefined;
  /** Draft purpose: puts the chosen password into the form. */
  use?: ((password: string) => void) | undefined;
}

/** Where a popover opens from, and where focus goes back to when it closes. */
export interface VaultPopOrigin {
  rect: PopAnchor;
  trigger?: HTMLElement;
  atPoint?: boolean;
  /** Looked up when the popover closes; the trigger itself when absent. */
  returnFocus?: (() => HTMLElement | null | undefined) | undefined;
}

export interface VaultPopState extends VaultPopRequest {
  id: number;
  open: boolean;
  anchor: PopAnchor;
  atPoint: boolean;
  trigger?: HTMLElement | undefined;
  returnFocus?: (() => HTMLElement | null | undefined) | undefined;
}

/** How long a closed popover stays mounted: the fade-out draws it. */
export const POP_FADE_MS = 200;

let state: VaultPopState | null = null;
let wipe: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function set(next: VaultPopState | null): void {
  state = next;
  listeners.forEach((listener) => listener());
}

const expanded = (el: HTMLElement | undefined, value: boolean) =>
  el?.setAttribute('aria-expanded', String(value));

/** Opens a popover from a trigger button, or from a point when it comes from a menu. */
export function openVaultPop(request: VaultPopRequest, from: VaultPopOrigin): void {
  expanded(state?.trigger, false);
  clearTimeout(wipe);
  expanded(from.trigger, true);
  set({
    ...request,
    id: (state?.id ?? 0) + 1,
    open: true,
    anchor: anchorOf(from.rect),
    atPoint: from.atPoint ?? false,
    trigger: from.trigger,
    returnFocus: from.returnFocus,
  });
}

/** The same trigger again closes what it opened. */
export function toggleVaultPop(
  request: VaultPopRequest,
  trigger: HTMLElement,
  returnFocus?: VaultPopOrigin['returnFocus'],
): void {
  if (state?.open && state.trigger === trigger) return closeVaultPop();
  openVaultPop(request, { rect: trigger.getBoundingClientRect(), trigger, returnFocus });
}

/** Focus leaves the popover before it is hidden: nothing may stay focused inside an aria-hidden box. */
function giveFocusBack(pop: VaultPopState): void {
  const target = pop.returnFocus?.() ?? pop.trigger;
  if (!target?.isConnected) return;
  const at = typeof document === 'undefined' ? null : document.activeElement;
  // focus that moved on by itself (another control) stays; the trigger's own focus does not
  if (at && at !== document.body && at !== pop.trigger && !at.closest('.pop')) return;
  target.focus({ preventScroll: true });
}

/**
 * Fades it out, then lets go of it: whatever it showed goes with its component. With an `id`
 * only that popover closes, so a late answer cannot close the next one. A click elsewhere passes
 * `refocus` false: the click decides where focus goes.
 */
export function closeVaultPop(id?: number, refocus = true): void {
  if (!state?.open || (id !== undefined && state.id !== id)) return;
  const { id: mine } = state;
  if (refocus) giveFocusBack(state);
  expanded(state.trigger, false);
  set({ ...state, open: false });
  clearTimeout(wipe);
  wipe = setTimeout(() => {
    if (state && state.id === mine && !state.open) set(null);
  }, POP_FADE_MS);
}

/** The login is gone (trashed): a popover open for it has nothing left to act on. */
export function closeVaultPopOf(itemId: string): void {
  if (state?.itemId === itemId) closeVaultPop(state.id);
}

/** At once, without the fade: locking, leaving the screen. */
export function dropVaultPop(): void {
  clearTimeout(wipe);
  expanded(state?.trigger, false);
  if (state) set(null);
}

export const isVaultPopOpen = (): boolean => state?.open ?? false;
export const vaultPopSnapshot = (): VaultPopState | null => state;

export function useVaultPop(): VaultPopState | null {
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
