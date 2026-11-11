import { useEffect, useRef, useState } from 'react';
import type { SyncDotState } from '../sync/dotState';

/**
 * The quiet status dot at the dock's right end. It grows in and out of the pill's width instead of
 * popping, and stays mounted (collapsed and inert) after its first showing so it can leave smoothly.
 */
export function SyncDot({ dot, onOpen }: { dot: SyncDotState | null; onOpen: () => void }) {
  const last = useRef(dot);
  if (dot) last.current = dot;
  const button = useRef<HTMLButtonElement>(null);
  const [on, setOn] = useState(false);
  const active = dot !== null;

  // one frame at the collapsed size first, so the width has something to grow from
  useEffect(() => {
    const frame = requestAnimationFrame(() => setOn(active));
    return () => cancelAnimationFrame(frame);
  }, [active]);

  // a collapsed dot cannot keep focus: it goes back to the dock item before it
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
