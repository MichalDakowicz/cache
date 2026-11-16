import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import '../../styles.vault.pop.css';
import { placePopover, type PopAnchor } from '../vault/popPlacement';
import { placementAnchor } from './qrPlacement';
import { useQrPopover } from './useQrPopover';

interface Props {
  /** The full address the code carries. */
  address: string;
}

/** Placed beside the pill in every case: the box grows from the pill's bottom edge. */
const NEVER_ABOVE = -1e4;

function Box({
  anchor,
  trigger,
  show,
  address,
  children,
}: {
  anchor: PopAnchor;
  trigger: HTMLElement;
  show: boolean;
  address: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const place = () => {
      const from = placementAnchor(
        anchor,
        () => (trigger.isConnected ? trigger.getBoundingClientRect() : null),
        innerWidth,
      );
      const at = placePopover(
        { ...from, top: NEVER_ABOVE },
        { w: el.offsetWidth, h: el.offsetHeight },
        { w: innerWidth, h: innerHeight },
      );
      el.style.left = `${at.left}px`;
      el.style.top = `${at.top ?? 0}px`;
      el.style.transformOrigin = at.origin;
    };
    place();
    window.addEventListener('resize', place);
    const frame = requestAnimationFrame(() => {
      setReady(true);
      el.focus({ preventScroll: true });
    });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', place);
    };
  }, [anchor, trigger]);

  return createPortal(
    <div
      ref={ref}
      className={show && ready ? 'pop qr show' : 'pop qr'}
      role="dialog"
      aria-label="Scan to open Cache"
      aria-hidden={!show}
      tabIndex={-1}
    >
      {children}
      <p className="qr-url mono">{address}</p>
    </div>,
    document.body,
  );
}

/** The "Show QR" pill and the popover that grows from it. */
export function ShowQr({ address }: Props) {
  const pop = useQrPopover(address);
  return (
    <>
      <button
        className="pill"
        type="button"
        data-qr-pop=""
        aria-haspopup="dialog"
        aria-expanded={pop.open}
        disabled={!address}
        onClick={(e) => pop.toggle(e.currentTarget)}
      >
        Show QR
      </button>
      {pop.shown && (
        <Box
          anchor={pop.shown.anchor}
          trigger={pop.shown.trigger}
          show={pop.open}
          address={address}
        >
          <div className="qr-tile">
            {pop.qr && (
              <svg
                viewBox={`0 0 ${pop.qr.size} ${pop.qr.size}`}
                shapeRendering="crispEdges"
                role="img"
                aria-label={`QR code for ${address}`}
              >
                <path fill="#1a1814" d={pop.qr.path} />
              </svg>
            )}
          </div>
        </Box>
      )}
    </>
  );
}
