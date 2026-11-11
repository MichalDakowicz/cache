import { Icon } from '../../ui/Icon';
import { splitTitle } from './sheetText';
import '../../styles.conflict.css';

/** A card's foot while its note or doc waits for a choice: it replaces the time and tags. */
export function ConflictMark() {
  return (
    <div className="meta conflict-meta">
      <Icon name="warn" />
      <span>{splitTitle}</span>
    </div>
  );
}
