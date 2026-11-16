import { useEffect, useRef } from 'react';
import type { OutlineItem } from '@cache/core';
import '../../styles.vault.pop.css';
import '../../styles.ask.pop.css';
import '../../styles.narrow.docs.css';
import {
  dropVaultPop,
  toggleVaultPop,
  useVaultPop,
  vaultPopSnapshot,
} from '../vault/vaultPopStore';
import { DocIcon } from './docIcons';
import { OutlinePop } from './OutlinePop';

interface Props {
  items: OutlineItem[];
  current: number;
  onGo: (item: OutlineItem) => void;
}

/** Below 1024 px the outline column is gone; this pill opens the same headings as a popover. */
export function OutlinePill({ items, current, onGo }: Props) {
  const button = useRef<HTMLButtonElement>(null);
  const pop = useVaultPop();
  const open = pop?.kind === 'outline' && pop.trigger === button.current ? pop : null;

  // the doc closing, or its last heading going, leaves nothing for the popover to point at
  const trigger = open?.trigger;
  useEffect(() => {
    if (!trigger) return;
    return () => {
      if (vaultPopSnapshot()?.trigger === trigger) dropVaultPop();
    };
  }, [trigger]);

  if (items.length === 0) return null;
  return (
    <>
      <button
        ref={button}
        className="pill outline-pill"
        type="button"
        aria-haspopup="dialog"
        aria-expanded="false"
        onClick={() => {
          if (button.current) {
            toggleVaultPop(
              { kind: 'outline', purpose: 'draft', itemId: null, align: 'left' },
              button.current,
            );
          }
        }}
      >
        <DocIcon name="rows" />
        Outline
      </button>
      {open && <OutlinePop pop={open} items={items} current={current} onGo={onGo} />}
    </>
  );
}
