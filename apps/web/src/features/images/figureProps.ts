import type { KeyboardEvent, MouseEvent } from 'react';
import type { ImageOps } from './types';

/** What makes a figure focusable: Enter opens it, Del removes it, right-click its menu. */
export function figureProps(id: string, ops: ImageOps) {
  return {
    className: 'img',
    tabIndex: 0,
    'data-image-id': id,
    // Shift+F10 and the menu key arrive here too
    onContextMenu: (e: MouseEvent<HTMLElement>) => {
      if ((e.target as Element).closest('figcaption')) return;
      e.preventDefault();
      e.stopPropagation();
      ops.menu(id, e.clientX, e.clientY);
    },
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      if (e.target !== e.currentTarget) return;
      // the browser's own contextmenu event for these keys never reaches a figure inside the body
      if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
        e.preventDefault();
        e.stopPropagation();
        const at = e.currentTarget.getBoundingClientRect();
        return ops.menu(id, at.left + 16, at.top + 16);
      }
      if (e.key !== 'Enter' && e.key !== 'Delete') return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Enter') ops.open(id);
      else ops.remove(id);
    },
  };
}
