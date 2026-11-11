import { Scroller } from '../../ui/Scroller';
import { SheetFrame } from '../conflict/SheetFrame';
import type { UnsyncedItem } from '../sync/unsynced';
import { copyTextLabel, disconnectHeading, disconnectLine } from './disconnectText';
import '../../styles.import.css';

interface Props {
  edits: number;
  items: UnsyncedItem[];
  closing: boolean;
  onCopy: () => void;
  /** Escape, the scrim or Cancel. */
  onCancel: () => void;
  onDisconnect: () => void;
}

/** The conflict sheet's frame around what Disconnect would throw away. */
export function DisconnectSheet({ edits, items, closing, onCopy, onCancel, onDisconnect }: Props) {
  const heading = disconnectHeading(edits);
  return (
    <SheetFrame label={heading} closing={closing} onDismiss={onCancel}>
      <h2>{heading}</h2>
      <p className="conflict-sub">{disconnectLine}</p>
      {items.length > 0 && (
        <Scroller hostClassName="import-host" className="import-list">
          <ul>
            {items.map((item) => (
              <li key={`${item.table}:${item.id}`}>{item.title}</li>
            ))}
          </ul>
        </Scroller>
      )}
      <div className="sheet-foot">
        <button className="pill ghost" onClick={onCopy}>
          {copyTextLabel}
        </button>
        <span className="grow" />
        <button className="pill ghost" onClick={onCancel}>
          Cancel
        </button>
        <button className="pill warn" onClick={onDisconnect}>
          Disconnect
        </button>
      </div>
    </SheetFrame>
  );
}
