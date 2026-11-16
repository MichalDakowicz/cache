import type { VaultItem } from '@cache/core';
import { Icon } from '../../ui/Icon';
import { VaultRow } from './VaultRow';

interface Props {
  items: VaultItem[];
  /** Null while a new login is being written: nothing in the list is the open one. */
  selectedId: string | null;
  loaded: boolean;
  query: string;
  onQuery: (query: string) => void;
  onSelect: (id: string) => void;
  onNew: () => void;
}

export function VaultList({ items, selectedId, loaded, query, onQuery, onSelect, onNew }: Props) {
  return (
    <div className="list pane-list" role="listbox" aria-label="Passwords">
      <div className="list-search">
        <input
          className="input"
          placeholder="Find a login"
          aria-label="Find a login"
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(e) => onQuery(e.target.value)}
        />
      </div>
      {items.map((item) => (
        <VaultRow key={item.id} item={item} selected={item.id === selectedId} onSelect={onSelect} />
      ))}
      {loaded && items.length === 0 && <p className="hint">Nothing here.</p>}
      <button className="pill ghost new-login" type="button" onClick={onNew}>
        <Icon name="plus" />
        New login
      </button>
    </div>
  );
}
