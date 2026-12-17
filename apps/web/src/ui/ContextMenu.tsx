import { useEffect, useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent } from 'react';
import { Icon } from './Icon';
import { closeContextMenu, useContextMenu } from './menuStore';
import { menuKey } from './menuKeys';
import { placeMenu } from './menuPlace';

/** A tree row indents by its depth up to this many steps, so a deep folder's name stays readable. */
const MAX_INDENT = 5;

/** Opens at the cursor and grows from that corner; flips when it would leave the window. */
export function ContextMenu() {
  const menu = useContextMenu();
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !menu?.open) return;
    const at = placeMenu(menu.x, menu.y, el.offsetWidth, el.offsetHeight, innerWidth, innerHeight);
    el.style.left = `${at.left}px`;
    el.style.top = `${at.top}px`;
    el.style.transformOrigin = `${at.flipX ? '100%' : '0'} ${at.flipY ? '100%' : '0'}`;
    if (menu.focus) el.querySelector('button')?.focus({ preventScroll: true });
  }, [menu?.id, menu?.open]);

  // A mouse-opened text menu keeps focus in the text so the selection stays (keyboard openers
  // get the focusing menu, which is what screen readers need). Its keys are decided here first.
  useEffect(() => {
    const el = ref.current;
    if (!el || !menu?.open || menu.focus) return;
    let at = -1;
    const items = () => [...el.querySelectorAll<HTMLElement>('button[role="menuitem"]')];
    const paint = (to: number) => {
      at = to;
      items().forEach((b, i) =>
        i === at ? b.setAttribute('data-active', '') : b.removeAttribute('data-active'),
      );
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest('.lock-gate')) return;
      const act = menuKey(e, at, items().length);
      if (act.do === 'ignore') return;
      if (act.do !== 'pass') {
        e.preventDefault();
        e.stopPropagation();
      }
      if (act.do === 'move') paint(act.to);
      else if (act.do === 'pick') items()[at]?.click();
      else closeContextMenu();
    };
    const onOver = (e: MouseEvent) => {
      const i = items().indexOf((e.target as Element).closest('button') as HTMLElement);
      if (i >= 0) paint(i);
    };
    document.addEventListener('keydown', onKey, true);
    el.addEventListener('mouseover', onOver);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      el.removeEventListener('mouseover', onOver);
    };
  }, [menu?.id, menu?.open, menu?.focus]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const buttons = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled')];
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
      onMouseDown={(e) => menu?.focus === false && e.preventDefault()}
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
                role={entry.checked === undefined ? 'menuitem' : 'menuitemradio'}
                aria-checked={entry.checked}
                disabled={entry.disabled}
                className={
                  [entry.danger && 'danger', entry.level && 'lvl', entry.current && 'cur']
                    .filter(Boolean)
                    .join(' ') || undefined
                }
                aria-disabled={entry.current || undefined}
                style={
                  entry.level
                    ? ({ '--lvl': Math.min(entry.level, MAX_INDENT) } as CSSProperties)
                    : undefined
                }
                onClick={() => {
                  if (entry.current) return;
                  closeContextMenu();
                  entry.onSelect();
                }}
              >
                <Icon name={entry.icon} />
                <span>{entry.label}</span>
                {entry.count !== undefined && <span className="cnt">{entry.count}</span>}
                {entry.keys && <kbd>{entry.keys}</kbd>}
              </button>
            );
        }
      })}
    </div>
  );
}
