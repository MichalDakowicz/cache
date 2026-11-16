import type { OutlineItem } from '@cache/core';
import { PopShell } from '../vault/PopShell';
import { closeVaultPop, type VaultPopState } from '../vault/vaultPopStore';

interface Props {
  pop: VaultPopState;
  items: OutlineItem[];
  /** Index in `items` of the heading the caret is under. */
  current: number;
  onGo: (item: OutlineItem) => void;
}

/** The headings as a list under the Outline pill: choosing one closes it and scrolls there. */
export function OutlinePop({ pop, items, current, onGo }: Props) {
  return (
    <PopShell pop={pop} label="Outline" className="pop-outline">
      <p className="label pop-label">Outline</p>
      <div className="pop-list">
        {items.map((item, i) => (
          <button
            key={item.line}
            type="button"
            className={`p-row${item.level > 1 ? ' sub' : ''}${item.level > 2 ? ' deep' : ''}${i === current ? ' on' : ''}`}
            aria-current={i === current ? 'location' : undefined}
            onClick={() => {
              // focus goes back to the pill first, then the page moves
              closeVaultPop(pop.id);
              onGo(item);
            }}
          >
            <span className="grow">{item.text}</span>
          </button>
        ))}
      </div>
    </PopShell>
  );
}
