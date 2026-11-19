import { useCallback, useEffect, useRef, useState } from 'react';
import type { PopAnchor } from '../vault/popPlacement';
import { toast } from '../../lib/toast';
import { buildQr } from './qrMatrix';
import type { QrShape } from './qrSvg';

/** How long a closed popover stays mounted: the fade-out draws it. */
const FADE_MS = 200;

interface Shown {
  anchor: PopAnchor;
  trigger: HTMLElement;
}

/**
 * Open state of the Show QR popover: it mounts when it opens, fades, and unmounts after. The
 * encoder is fetched on the first open only. Esc, a click elsewhere and scrolling close it.
 */
export function useQrPopover(address: string) {
  const [shown, setShown] = useState<Shown | null>(null);
  const [open, setOpen] = useState(false);
  const [qr, setQr] = useState<QrShape | null>(null);
  const wipe = useRef<ReturnType<typeof setTimeout>>();
  const trigger = useRef<HTMLElement | null>(null);

  const close = useCallback((refocus = true) => {
    setOpen(false);
    if (refocus) trigger.current?.focus({ preventScroll: true });
    clearTimeout(wipe.current);
    wipe.current = setTimeout(() => setShown(null), FADE_MS);
  }, []);

  const toggle = useCallback(
    (button: HTMLElement) => {
      if (open) return close();
      clearTimeout(wipe.current);
      trigger.current = button;
      const { left, top, right, bottom } = button.getBoundingClientRect();
      setShown({ anchor: { left, top, right, bottom }, trigger: button });
      setOpen(true);
    },
    [open, close],
  );

  useEffect(() => {
    if (!open || !address) return;
    let live = true;
    buildQr(address).then(
      (shape) => live && setQr(shape),
      () => {
        if (!live) return;
        close();
        toast('Could not reach the server');
      },
    );
    return () => {
      live = false;
    };
  }, [open, address, close]);

  useEffect(() => {
    if (!open) return;
    const inside = (t: EventTarget | null) =>
      t instanceof Element && t.closest('.pop.qr, [data-qr-pop], .ctx') !== null;
    const onDown = (e: PointerEvent) => {
      if (!inside(e.target)) close(false);
    };
    const onScroll = (e: Event) => {
      if (!inside(e.target)) close(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      close();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open, close]);

  useEffect(() => () => clearTimeout(wipe.current), []);

  return { shown, open, qr, toggle, close };
}
