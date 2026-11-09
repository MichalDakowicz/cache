import { useEffect } from 'react';
import { emitAppEvent } from '../../lib/appEvents';
import { closeContextMenu, isContextMenuOpen } from '../../ui/menuStore';
import type { ShellActions } from './useShellActions';

interface Options {
  actions: ShellActions;
  paletteOpen: boolean;
  togglePalette: () => void;
}

const isEditing = (target: EventTarget | null) =>
  target instanceof HTMLElement && target.matches('input, textarea, select, [contenteditable]');

/**
 * Keyboard first. Ctrl K works everywhere; single keys only when nothing is being typed.
 * The shell answers for its own layers (menu, palette); Escape otherwise goes to the screen.
 */
export function useShortcuts({ actions, paletteOpen, togglePalette }: Options): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (mod && key === 'k') {
        e.preventDefault();
        return togglePalette();
      }
      if (isContextMenuOpen()) return key === 'escape' ? closeContextMenu() : undefined;
      if (paletteOpen) return;
      if (key === 'escape') return emitAppEvent({ type: 'escape' });
      if (mod && e.key === ',') {
        e.preventDefault();
        return actions.go('settings');
      }
      if (mod || e.altKey || e.shiftKey || isEditing(e.target)) return;
      if (key === 'n') {
        e.preventDefault();
        actions.newNote();
      } else if (key === 'd') actions.newDoc();
      else if (key === 'f') actions.focus();
      else if (key === 'l') actions.lock();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [actions, paletteOpen, togglePalette]);
}
