import { useEffect } from 'react';
import { isContextMenuOpen } from '../../ui/menuStore';
import { closeVaultPop, isVaultPopOpen } from './vaultPopStore';

/**
 * What closes a popover: a click elsewhere (the click decides where focus goes), Esc (without Esc
 * also leaving an edit, and leaving a context menu over it to the menu), and scrolling whatever
 * carries its trigger, which would leave it hanging in the air. A popover that came from a menu
 * stays where the menu was, and scrolling inside the popover is its own content.
 */
export function usePopDismiss(trigger: HTMLElement | undefined): void {
  useEffect(() => {
    const inside = (target: EventTarget | null) =>
      target instanceof Element && target.closest('.pop, [data-vault-pop], .ctx') !== null;
    const onPointerDown = (e: PointerEvent) => {
      if (!inside(e.target)) closeVaultPop(undefined, false);
    };
    const onScroll = (e: Event) => {
      const t = e.target;
      const carriesTrigger =
        t instanceof Document || (t instanceof Node && t.contains(trigger ?? null));
      if (trigger && carriesTrigger && !inside(t)) closeVaultPop();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !isVaultPopOpen() || isContextMenuOpen()) return;
      // a field inside the popover that uses Esc for itself (the model name) keeps it
      if (e.target instanceof Element && e.target.closest('[data-keeps-esc]')) return;
      e.stopPropagation();
      e.preventDefault();
      closeVaultPop();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [trigger]);
}
