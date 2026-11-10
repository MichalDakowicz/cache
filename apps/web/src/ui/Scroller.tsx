import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useOverlayScroll, type ScrollInset } from './useOverlayScroll';

interface Props {
  children: ReactNode;
  className?: string;
  hostClassName?: string;
  inset?: ScrollInset;
  /** Content fades out under the dock once scrolled. */
  fade?: boolean;
  /** Scroll back to the top when this changes. */
  resetKey?: string;
}

const DEFAULT_INSET: ScrollInset = { top: 8, bottom: 8 };

export function Scroller({
  children,
  className = '',
  hostClassName = '',
  inset = DEFAULT_INSET,
  fade = false,
  resetKey,
}: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);
  useOverlayScroll({ scroller, rail, thumb }, inset);

  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [resetKey]);

  return (
    <div className={`cs-host ${hostClassName}`}>
      <div
        ref={scroller}
        className={`cs ${className}${fade && scrolled ? ' scrolled' : ''}`}
        onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 4)}
      >
        {children}
      </div>
      <div ref={rail} className="cs-rail" hidden>
        <div ref={thumb} className="cs-thumb" />
      </div>
    </div>
  );
}
