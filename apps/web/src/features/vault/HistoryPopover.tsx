import { useEffect, useRef } from 'react';
import type { SecretSession } from '@cache/core';
import '../../styles.narrow.vault.pop.css';
import { HistoryLine } from './HistoryLine';
import { focusInto } from '../../lib/trapTab';
import { usePasswordHistory } from './usePasswordHistory';

interface Props {
  session: SecretSession;
  itemId: string;
  onClose: () => void;
}

/** The login's old passwords, newest first. Revealed ones are masked again when this closes. */
export function HistoryPopover({ session, itemId, onClose }: Props) {
  const rows = usePasswordHistory(session, itemId, onClose);
  const list = useRef<HTMLDivElement>(null);
  // the lines arrive after the box opened: focus waiting on the box itself moves to the first one
  useEffect(() => {
    const box = list.current?.closest<HTMLElement>('.pop');
    if (box && document.activeElement === box) focusInto(box);
  }, [rows]);
  if (!rows) return null;
  if (!rows.length) {
    return <p className="pop-set dim">Nothing here.</p>;
  }
  return (
    <div className="hist" ref={list}>
      {rows.map((row) => (
        <HistoryLine key={row.id} row={row} />
      ))}
    </div>
  );
}
