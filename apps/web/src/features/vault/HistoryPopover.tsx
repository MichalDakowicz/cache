import type { SecretSession } from '@cache/core';
import { HistoryLine } from './HistoryLine';
import { usePasswordHistory } from './usePasswordHistory';

interface Props {
  session: SecretSession;
  itemId: string;
  onClose: () => void;
}

/** The login's old passwords, newest first. Revealed ones are masked again when this closes. */
export function HistoryPopover({ session, itemId, onClose }: Props) {
  const rows = usePasswordHistory(session, itemId, onClose);
  if (!rows) return null;
  if (!rows.length) {
    return <p className="pop-set dim">Nothing here.</p>;
  }
  return (
    <div className="hist">
      {rows.map((row) => (
        <HistoryLine key={row.id} row={row} />
      ))}
    </div>
  );
}
