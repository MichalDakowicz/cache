import type { Section } from '../../lib/route';
import { Icon } from '../../ui/Icon';
import type { IconName } from '../../ui/icons';

const ITEMS: { section: Section; label: string; icon: IconName }[] = [
  { section: 'notes', label: 'Notes', icon: 'note' },
  { section: 'vault', label: 'Vault', icon: 'key' },
  { section: 'envs', label: 'Envs', icon: 'env' },
  { section: 'ask', label: 'Ask', icon: 'ask' },
];

export function Dock({ section, go }: { section: Section; go: (section: Section) => void }) {
  return (
    <nav className="dock-wrap" aria-label="Sections">
      <div className="dock">
        {ITEMS.map((entry) => (
          <button
            key={entry.section}
            className="dock-item"
            aria-current={entry.section === section ? 'page' : undefined}
            onClick={() => go(entry.section)}
          >
            <Icon name={entry.icon} />
            <span>{entry.label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}
