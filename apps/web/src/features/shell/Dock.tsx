import type { Section } from '../../lib/route';
import { Icon } from '../../ui/Icon';
import { NavButtons } from './NavButtons';
import type { IconName } from '../../ui/icons';

const ITEMS: { section: Section; label: string; icon: IconName }[] = [
  { section: 'notes', label: 'Notes', icon: 'note' },
  { section: 'vault', label: 'Vault', icon: 'key' },
  { section: 'envs', label: 'Envs', icon: 'env' },
  { section: 'ask', label: 'Ask', icon: 'ask' },
];

export function Dock({ section, go }: { section: Section; go: (section: Section) => void }) {
  return (
    <div className="dock-wrap">
      <nav className="dock" aria-label="Sections">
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
      </nav>
      <NavButtons />
    </div>
  );
}
