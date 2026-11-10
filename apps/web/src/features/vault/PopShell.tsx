import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { focusInto, trapTab } from '../../lib/trapTab';
import { usePopDismiss } from './usePopDismiss';
import { usePopPlacement } from './usePopPlacement';
import type { VaultPopState } from './vaultPopStore';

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
 * The popover's box: a modal dialog placed beside its trigger that grows from it. Tab stays
 * inside it; it closes on Esc, on a click outside, on scrolling the page and with the screen, and
 * hands focus back as it closes. It sits on the body so no transformed ancestor moves it.
 */
export function PopShell({ pop, label, className, minHeight = 0, children }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const ready = usePopPlacement(ref, pop, minHeight);
  usePopDismiss(pop.trigger);

  // a hidden box cannot take focus, so it moves in once the box is drawn: the first Tab stays inside
  useEffect(() => {
    if (ready && ref.current) focusInto(ref.current);
  }, [ready]);

  return createPortal(
    <div
      ref={ref}
      className={`pop${className ? ` ${className}` : ''}${pop.open && ready ? ' show' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      aria-hidden={!pop.open}
      tabIndex={-1}
      onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => trapTab(e, e.currentTarget)}
    >
      {children}
    </div>,
    document.body,
  );
}
