import { useEffect } from 'react';
import { emitAppEvent } from '../../lib/appEvents';
import { goBack, goForward } from '../../lib/nav';
import { lockState } from '../lock/lockStore';
import { closeContextMenu, isContextMenuOpen } from '../../ui/menuStore';
import type { ShellActions } from './useShellActions';

interface Options {
  actions: ShellActions;
  paletteOpen: boolean;
  togglePalette: () => void;
}

const isEditing = (target: EventTarget | null) =>
  target instanceof HTMLElement && target.matches('input, textarea, select, [contenteditable]');

/** A split is showing: its boxes and buttons are being answered, and focus may sit nowhere. */
const splitShowing = () => document.querySelector('.split-view') !== null;

const isMac = /mac/i.test(navigator.platform);

/** Alt Left / Alt Right (Cmd [ / ] on a Mac, where Option Left moves by word) step through history. */
function historyStep(e: KeyboardEvent): 'back' | 'forward' | null {
  if (e.ctrlKey || e.shiftKey) return null;
  if (isMac) {
    if (!e.metaKey || e.altKey) return null;
    return e.key === '[' ? 'back' : e.key === ']' ? 'forward' : null;
  }
  if (!e.altKey || e.metaKey) return null;
  return e.key === 'ArrowLeft' ? 'back' : e.key === 'ArrowRight' ? 'forward' : null;
}

/**
 * Keyboard first. Ctrl K works everywhere; single keys only when nothing is being typed.
 * The shell answers for its own layers (menu, palette); Escape otherwise goes to the screen.
 */
export function useShortcuts({ actions, paletteOpen, togglePalette }: Options): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // the lock screen's own field and buttons share the document: nothing here may react to them
      if (lockState().phase !== 'open') return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (mod && key === 'k') {
        e.preventDefault();
        return togglePalette();
      }
      const step = historyStep(e);
      if (step && !paletteOpen && !isContextMenuOpen()) {
        e.preventDefault();
        return step === 'back' ? goBack() : goForward();
      }
      if (isContextMenuOpen()) return key === 'escape' ? closeContextMenu() : undefined;
      if (paletteOpen) return;
      if (key === 'escape') return emitAppEvent({ type: 'escape' });
      if (mod && e.key === ',') {
        e.preventDefault();
        return actions.go('settings');
      }
      if (mod || e.altKey || e.shiftKey || isEditing(e.target) || splitShowing()) return;
      if (key === 'n') {
        e.preventDefault();
        actions.newNote();
      } else if (key === 'd') {
        e.preventDefault();
        actions.newDoc();
      } else if (key === 'f') {
        e.preventDefault();
        actions.focus();
      } else if (key === 'l') {
        e.preventDefault();
        actions.lock();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [actions, paletteOpen, togglePalette]);
}
