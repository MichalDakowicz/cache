import { isMacPlatform } from './shortcutLabel';

/** A mousedown that should move focus or the caret: the main button, not a Mac Ctrl+click (a right-click there). */
export const isPrimary = (
  e: { button: number; ctrlKey?: boolean },
  mac = isMacPlatform(),
): boolean => e.button === 0 && !(mac && e.ctrlKey);

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export const pointInBoxes = (boxes: Iterable<Box>, x: number, y: number): boolean =>
  [...boxes].some((b) => x >= b.left && x <= b.right && y >= b.top && y <= b.bottom);

/** True when the point lies on text that is selected now. */
export function pointInSelection(x: number, y: number): boolean {
  const sel = getSelection();
  if (!sel || sel.isCollapsed) return false;
  for (let i = 0; i < sel.rangeCount; i++) {
    if (pointInBoxes(sel.getRangeAt(i).getClientRects(), x, y)) return true;
  }
  return false;
}

/** A right-click on selected text keeps the selection: handlers that would move the caret leave it. */
export const keepsSelection = (
  e: { button: number; ctrlKey?: boolean; clientX: number; clientY: number },
  mac = isMacPlatform(),
): boolean => !isPrimary(e, mac) && pointInSelection(e.clientX, e.clientY);
