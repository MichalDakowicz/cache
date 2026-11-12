import { useRef } from 'react';
import type { Turn } from '@cache/core';
import { Icon } from '../../ui/Icon';
import { toggleVaultPop, useVaultPop } from '../vault/vaultPopStore';
import { SavePop } from './SavePop';

interface Props {
  turn: Turn;
  /** The drawn "Save as note" pill; false is the same button, quieter. */
  primary: boolean;
}

/** "Save as note": opens the save popover instead of saving at once. */
export function SaveButton({ turn, primary }: Props) {
  const button = useRef<HTMLButtonElement>(null);
  const pop = useVaultPop();

  return (
    <>
      <button
        ref={button}
        className={primary ? 'pill' : 'pill ghost'}
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          if (button.current) {
            toggleVaultPop(
              { kind: 'save', purpose: 'draft', itemId: null, align: 'left' },
              button.current,
            );
          }
        }}
      >
        <Icon name="plus" />
        Save as note
      </button>
      {pop?.kind === 'save' && pop.trigger === button.current && <SavePop pop={pop} turn={turn} />}
    </>
  );
}
