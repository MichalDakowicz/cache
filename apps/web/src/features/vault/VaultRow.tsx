import { memo } from 'react';
import type { VaultItem } from '@cache/core';
import { badgeLetter, subLine } from './vaultText';

interface Props {
  item: VaultItem;
  selected: boolean;
  onSelect: (id: string) => void;
}

export const VaultRow = memo(function VaultRow({ item, selected, onSelect }: Props) {
  const sub = subLine(item);
  return (
    <button
      className="row"
      role="option"
      aria-selected={selected}
      data-ctx="login"
      data-id={item.id}
      onClick={() => onSelect(item.id)}
    >
      <span className="mono-badge">{badgeLetter(item.title)}</span>
      <span className="grow">
        <span className="t">{item.title}</span>
        {sub && <span className="s">{sub}</span>}
      </span>
    </button>
  );
});
