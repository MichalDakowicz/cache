import { isContextMenuOpen } from '../ui/menuStore';

/** Layers that sit over a note sheet: the palette, a popover, an open menu, any modal. */
export const OVER_SHEET = '.palette.show, .pop.show, .ctx.show, [aria-modal="true"]';

/** Layers that sit over the page: those over a sheet, and a sheet's own scrim. */
export const OVERLAYS = `${OVER_SHEET}, .scrim.show`;

/** Whether something sits over the page, so keys and pastes belong to it and not to the screen. */
export function overlayOpen(
  root: Pick<ParentNode, 'querySelector'> = document,
  menuOpen: () => boolean = isContextMenuOpen,
): boolean {
  return menuOpen() || root.querySelector(OVERLAYS) !== null;
}

/** Like `overlayOpen`, but a note sheet and its scrim do not count: what is inside the sheet is ours. */
export function overSheetOpen(
  root: Pick<ParentNode, 'querySelector'> = document,
  menuOpen: () => boolean = isContextMenuOpen,
): boolean {
  return menuOpen() || root.querySelector(OVER_SHEET) !== null;
}
