import { isContextMenuOpen } from '../ui/menuStore';

/** Layers that sit over the page: the palette and its scrim, a popover, an open menu, any modal. */
export const OVERLAYS = '.palette.show, .scrim.show, .pop.show, .ctx.show, [aria-modal="true"]';

/** Whether something sits over the page, so keys and pastes belong to it and not to the screen. */
export function overlayOpen(
  root: Pick<ParentNode, 'querySelector'> = document,
  menuOpen: () => boolean = isContextMenuOpen,
): boolean {
  return menuOpen() || root.querySelector(OVERLAYS) !== null;
}
