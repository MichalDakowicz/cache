import { useEffect } from 'react';
import { lockState } from '../lock/lockStore';
import { closeContextMenu, menuForTarget, openContextMenu } from '../../ui/menuStore';
import { pageMenu, textMenu } from './menus';
import type { ShellActions } from './useShellActions';

/**
 * Right-click opens Cache's own menu everywhere. Text first, then whatever a screen registered
 * for the clicked target (data-ctx), then the page menu.
 */
export function useContextMenuHost(actions: ShellActions, openPalette: () => void): void {
  useEffect(() => {
    const onContextMenu = (e: MouseEvent) => {
      if (!(e.target instanceof Element) || lockState().phase !== 'open') return;
      e.preventDefault();
      const typing = e.target.closest('input, textarea, [contenteditable]');
      const items =
        typing || String(getSelection() ?? '')
          ? textMenu(actions, e.target)
          : (menuForTarget(e.target) ?? pageMenu(actions, openPalette));
      openContextMenu(items, e.clientX, e.clientY);
    };
    const onPointerDown = (e: PointerEvent) => {
      if (!(e.target instanceof Element) || !e.target.closest('.ctx')) closeContextMenu();
    };
    document.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('scroll', closeContextMenu, true);
    window.addEventListener('blur', closeContextMenu);
    window.addEventListener('resize', closeContextMenu);
    return () => {
      document.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('scroll', closeContextMenu, true);
      window.removeEventListener('blur', closeContextMenu);
      window.removeEventListener('resize', closeContextMenu);
    };
  }, [actions, openPalette]);
}
