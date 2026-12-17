import { useLayoutEffect, useRef, type RefObject } from 'react';
import { trapTab } from '../../lib/trapTab';
import { isContextMenuOpen } from '../../ui/menuStore';
import type { Viewer } from './useViewer';
import type { ImageOps } from './types';

/**
 * Arrows step, Escape closes the caption edit, then the menu, then the viewer. Heard before
 * anything under the viewer, so no key reaches the sheet or the screen.
 */
export function useViewerKeys(
  box: RefObject<HTMLElement>,
  viewer: Viewer,
  ops: ImageOps,
  id: string,
): void {
  const now = useRef({ viewer, ops, id });
  now.current = { viewer, ops, id };

  // layout: the first Escape may come before any paint
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = box.current;
      // the menu has its own keys, and closes itself on Escape
      if (!el || isContextMenuOpen()) return;
      const { viewer, ops, id } = now.current;
      const target = e.target as HTMLElement;
      const typing = target.classList?.contains('viewer-cap');
      // Enter and Space press the focused button
      const press = e.key === 'Enter' || e.key === ' ';
      if (e.key === 'Tab') trapTab(e, el);
      if (typing && e.key !== 'Escape' && e.key !== 'Tab') return;
      e.stopPropagation();
      if (press || e.key === 'Tab') return;
      e.preventDefault();
      if (e.key === 'Escape') {
        if (!typing) viewer.close(viewer.closing);
        else el.focus();
      } else if (e.key === 'ArrowLeft') viewer.step(-1);
      else if (e.key === 'ArrowRight') viewer.step(1);
      else if (e.key === 'Delete') ops.remove(id);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
}
