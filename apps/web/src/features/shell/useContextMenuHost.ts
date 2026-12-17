import { useEffect } from 'react';
import { lockState, onLeaveOpen } from '../lock/lockStore';
import { isMacPlatform } from '../../lib/shortcutLabel';
import { pointInSelection } from '../../lib/primaryButton';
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
      const mouse = e.button === 2 || (isMacPlatform() && e.ctrlKey);
      const selected = mouse
        ? pointInSelection(e.clientX, e.clientY)
        : !!String(getSelection() ?? '');
      if (typing || selected) {
        // a mouse-opened menu leaves focus in the text, so the selection it acts on stays
        openContextMenu(
          textMenu(actions, e.target),
          e.clientX,
          e.clientY,
          undefined,
          e.button !== 2 && !(isMacPlatform() && e.ctrlKey),
        );
        return;
      }
      const screen = menuForTarget(e.target);
      if (screen) openContextMenu(screen.items, e.clientX, e.clientY, screen.owner);
      else openContextMenu(pageMenu(actions, openPalette), e.clientX, e.clientY);
    };
    const onPointerDown = (e: PointerEvent) => {
      if (!(e.target instanceof Element) || !e.target.closest('.ctx')) closeContextMenu();
    };
    // the page scrolling closes it; the menu's own scroll (a long Move to… tree, focus) does not
    const onScroll = (e: Event) => {
      if (!(e.target instanceof Element) || !e.target.closest('.ctx')) closeContextMenu();
    };
    const offLock = onLeaveOpen(closeContextMenu);
    document.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('scroll', onScroll, true);
    window.addEventListener('blur', closeContextMenu);
    window.addEventListener('resize', closeContextMenu);
    return () => {
      offLock();
      document.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('blur', closeContextMenu);
      window.removeEventListener('resize', closeContextMenu);
    };
  }, [actions, openPalette]);
}
