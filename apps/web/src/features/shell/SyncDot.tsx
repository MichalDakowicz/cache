import { useEffect, useRef, useState } from 'react';
import type { SyncDotState } from '../sync/dotState';

/**
 * The quiet status dot, laid over the last dock item's right padding so nothing in the dock moves. It
 * fades and scales in and out, and stays mounted (inert) after its first showing so it can leave
 * smoothly.
 */
export function SyncDot({ dot, onOpen }: { dot: SyncDotState | null; onOpen: () => void }) {
  const last = useRef(dot);
  if (dot) last.current = dot;
  const button = useRef<HTMLButtonElement>(null);
  const [on, setOn] = useState(false);
  const active = dot !== null;

  // one frame in the hidden state first, so the transition has something to start from
  useEffect(() => {
    const frame = requestAnimationFrame(() => setOn(active));
    return () => cancelAnimationFrame(frame);
  }, [active]);

  // a hidden dot cannot keep focus: it goes back to the dock item before it (Ask)
  useEffect(() => {
    const el = button.current;
    if (active || !el || document.activeElement !== el) return;
    const before = el.previousElementSibling;
    if (before instanceof HTMLElement) before.focus();
    else el.blur();
  }, [active]);

  const shown = dot ?? last.current;
  if (!shown) return null;
  return (
    <button
      ref={button}
      className="dock-dot"
      data-on={on}
      data-tone={shown.tone}
      title={active ? shown.label : undefined}
      aria-label={active ? shown.label : undefined}
      aria-hidden={!on || undefined}
      tabIndex={on ? 0 : -1}
      onClick={onOpen}
    />
  );
}
