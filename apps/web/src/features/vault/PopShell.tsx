import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { placePopover } from './popPlacement';
import { closeVaultPop, isVaultPopOpen, type VaultPopState } from './vaultPopStore';

interface Props {
  pop: VaultPopState;
  label: string;
  /** `gen` for the generator's wider box. */
  className?: string;
  /** Content that arrives late: placement is decided for at least this height. */
  minHeight?: number;
  children: ReactNode;
}

/**
 * The popover's box. It is placed beside its trigger, grows from it, and closes on Esc (without
 * Esc also leaving an edit), on a click outside, and with the screen. It sits on the body so no
 * transformed ancestor moves it.
 */
export function PopShell({ pop, label, className, minHeight = 0, children }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const at = placePopover(
      pop.anchor,
      { w: el.offsetWidth, h: Math.max(el.offsetHeight, minHeight) },
      { w: innerWidth, h: innerHeight },
      pop.atPoint,
    );
    el.style.left = `${at.left}px`;
    el.style.top = at.top === undefined ? 'auto' : `${at.top}px`;
    el.style.bottom = at.bottom === undefined ? 'auto' : `${at.bottom}px`;
    el.style.transformOrigin = at.origin;
    el.focus({ preventScroll: true });
    // drawn closed for one frame, so the grow has something to grow from
    const frame = requestAnimationFrame(() => setReady(true));
    const trigger = pop.trigger;
    return () => {
      cancelAnimationFrame(frame);
      const at = document.activeElement;
      if (trigger?.isConnected && (!at || at === document.body)) trigger.focus();
    };
  }, [pop.anchor, pop.atPoint, pop.trigger, minHeight]);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (t?.closest('.pop, [data-vault-pop]')) return;
      closeVaultPop();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !isVaultPopOpen()) return;
      e.stopPropagation();
      e.preventDefault();
      closeVaultPop();
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, []);

  return createPortal(
    <div
      ref={ref}
      className={`pop${className ? ` ${className}` : ''}${pop.open && ready ? ' show' : ''}`}
      role="dialog"
      aria-label={label}
      aria-hidden={!pop.open}
      tabIndex={-1}
    >
      {children}
    </div>,
    document.body,
  );
}
