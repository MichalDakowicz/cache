import { useSyncExternalStore } from 'react';
import { anchorOf, type PopAnchor } from './popPlacement';

export type VaultPopKind = 'generate' | 'history';
/** `save` writes the new password to the login; `draft` only fills the edit form. */
export type VaultPopPurpose = 'save' | 'draft';

/** What opens a popover. Ids and a callback only: never a password. */
export interface VaultPopRequest {
  kind: VaultPopKind;
  purpose: VaultPopPurpose;
  itemId: string | null;
  /** Draft purpose: puts the chosen password into the form. */
  use?: ((password: string) => void) | undefined;
}

export interface VaultPopState extends VaultPopRequest {
  id: number;
  open: boolean;
  anchor: PopAnchor;
  atPoint: boolean;
  trigger?: HTMLElement | undefined;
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
export function openVaultPop(
  request: VaultPopRequest,
  from: { rect: PopAnchor; trigger?: HTMLElement; atPoint?: boolean },
): void {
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
  });
}

/** The same trigger again closes what it opened. */
export function toggleVaultPop(request: VaultPopRequest, trigger: HTMLElement): void {
  if (state?.open && state.trigger === trigger) return closeVaultPop();
  openVaultPop(request, { rect: trigger.getBoundingClientRect(), trigger });
}

/** Fades it out, then lets go of it: whatever it showed goes with its component. */
export function closeVaultPop(): void {
  if (!state?.open) return;
  const { id } = state;
  expanded(state.trigger, false);
  set({ ...state, open: false });
  clearTimeout(wipe);
  wipe = setTimeout(() => {
    if (state && state.id === id && !state.open) set(null);
  }, POP_FADE_MS);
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
