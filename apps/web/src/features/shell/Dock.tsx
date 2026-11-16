import type { RowRef } from '@cache/core';
import type { Section } from '../../lib/route';
import { Icon } from '../../ui/Icon';
import { dotTarget, syncDot } from '../sync/dotState';
import { useSyncStatus } from '../sync/useSyncStatus';
import { NavButtons } from './NavButtons';
import { SyncDot } from './SyncDot';
import type { IconName } from '../../ui/icons';

const ITEMS: { section: Section; label: string; icon: IconName }[] = [
  { section: 'notes', label: 'Notes', icon: 'note' },
  { section: 'vault', label: 'Vault', icon: 'key' },
  { section: 'envs', label: 'Envs', icon: 'env' },
  { section: 'ask', label: 'Ask', icon: 'ask' },
];

interface Props {
  section: Section;
  go: (section: Section) => void;
  openItem: (item: RowRef) => void;
}

export function Dock({ section, go, openItem }: Props) {
  const { status, waiting, refused, conflicted } = useSyncStatus();
  const openDot = () => {
    const target = dotTarget(status, refused, conflicted);
    if (target === 'settings') go('settings');
    else openItem(target);
  };
  return (
    <div className="dock-wrap">
      <nav className="dock" aria-label="Sections">
        {ITEMS.map((entry) => (
          <button
            key={entry.section}
            className="dock-item"
            aria-label={entry.label}
            aria-current={entry.section === section ? 'page' : undefined}
            onClick={() => go(entry.section)}
          >
            <Icon name={entry.icon} />
            <span>{entry.label}</span>
          </button>
        ))}
        <SyncDot dot={syncDot(status, waiting ?? 0)} onOpen={openDot} />
      </nav>
      <NavButtons />
    </div>
  );
}
