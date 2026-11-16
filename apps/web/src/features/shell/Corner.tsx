import { shortcutLabel } from '../../lib/shortcutLabel';
import { Icon } from '../../ui/Icon';
import { LockTimer } from './LockTimer';

interface Props {
  onSearch: () => void;
  onLock: () => void;
  onSettings: () => void;
}

/** Search, lock, settings. Never moves. */
export function Corner({ onSearch, onLock, onSettings }: Props) {
  return (
    <div className="corner">
      <LockTimer />
      <button
        className="search-pill"
        aria-label="Search or ask"
        aria-keyshortcuts="Control+K Meta+K"
        onClick={onSearch}
      >
        <Icon name="search" />
        <span className="sp-label">Search or ask</span>
        <kbd>{shortcutLabel('K')}</kbd>
      </button>
      <button className="icon-btn" title="Lock now" aria-label="Lock now" onClick={onLock}>
        <Icon name="lock" />
      </button>
      <button className="icon-btn" title="Settings" aria-label="Settings" onClick={onSettings}>
        <Icon name="settings" />
      </button>
    </div>
  );
}
