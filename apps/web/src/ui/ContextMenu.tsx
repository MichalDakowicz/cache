import { useLayoutEffect, useRef, type KeyboardEvent } from 'react';
import { Icon } from './Icon';
import { closeContextMenu, useContextMenu } from './menuStore';

const EDGE = 8;

/** Opens at the cursor and grows from that corner; flips when it would leave the window. */
export function ContextMenu() {
  const menu = useContextMenu();
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !menu?.open) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const flipX = menu.x + w > innerWidth - EDGE;
    const flipY = menu.y + h > innerHeight - EDGE;
    el.style.left = `${Math.max(EDGE, flipX ? menu.x - w : menu.x)}px`;
    el.style.top = `${Math.max(EDGE, flipY ? menu.y - h : menu.y)}px`;
    el.style.transformOrigin = `${flipX ? '100%' : '0'} ${flipY ? '100%' : '0'}`;
    el.querySelector('button')?.focus({ preventScroll: true });
  }, [menu?.id, menu?.open]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const buttons = [...e.currentTarget.querySelectorAll('button')];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const step = e.key === 'ArrowDown' ? 1 : -1;
    buttons[(at + step + buttons.length) % buttons.length]?.focus();
  };

  return (
    <div
      ref={ref}
      className={`ctx${menu?.open ? ' show' : ''}`}
      role="menu"
      aria-hidden={!menu?.open}
      onKeyDown={onKeyDown}
    >
      {menu?.items.map((entry, i) => {
        switch (entry.kind) {
          case 'head':
            return (
              <p className="ctx-head" key={`${menu.id}-${i}`}>
                {entry.text}
              </p>
            );
          case 'separator':
            return <hr key={`${menu.id}-${i}`} />;
          case 'custom':
            return <div key={`${menu.id}-${i}`}>{entry.node}</div>;
          case 'item':
            return (
              <button
                key={`${menu.id}-${i}`}
                role="menuitem"
                className={entry.danger ? 'danger' : undefined}
                onClick={() => {
                  closeContextMenu();
                  entry.onSelect();
                }}
              >
                <Icon name={entry.icon} />
                <span>{entry.label}</span>
                {entry.keys && <kbd>{entry.keys}</kbd>}
              </button>
            );
        }
      })}
    </div>
  );
}
