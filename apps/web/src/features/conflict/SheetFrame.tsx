import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { isContextMenuOpen } from '../../ui/menuStore';
import { focusInto, trapTab } from '../../lib/trapTab';
import { animateIn, animateOut } from './motion';
import '../../styles.conflict.css';
import '../../styles.narrow.conflict.css';

interface Props {
  label: string;
  closing: boolean;
  /** Escape or the scrim. */
  onDismiss: () => void;
  children: ReactNode;
}

/** The conflict sheet's frame: scrim, grow-in and fade-out, focus kept inside, Escape closes. */
export function SheetFrame({ label, closing, onDismiss, children }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;

  useLayoutEffect(() => {
    const from = document.activeElement;
    if (box.current) {
      animateIn(box.current);
      focusInto(box.current);
    }
    return () => {
      if (from instanceof HTMLElement && from.isConnected) from.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    if (closing && box.current) animateOut(box.current);
  }, [closing]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || isContextMenuOpen()) return;
      e.preventDefault();
      e.stopPropagation();
      dismiss.current();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, []);

  return (
    <>
      <div className={closing ? 'scrim' : 'scrim show'} onClick={onDismiss} />
      <div
        ref={box}
        className={closing ? 'sheet conflict closing' : 'sheet conflict'}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        onKeyDown={(e) => box.current && trapTab(e, box.current)}
      >
        {children}
      </div>
    </>
  );
}
