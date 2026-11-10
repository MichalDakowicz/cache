import { useCallback, useMemo, useState, type MouseEvent } from 'react';
import type { SecretSession } from '@cache/core';
import { navigate } from '../../lib/nav';
import { vaultHash, vaultTarget } from '../../lib/route';
import { useRoute } from '../../lib/useRoute';
import { LoginForm } from './LoginForm';
import { VaultDetail } from './VaultDetail';
import { VaultList } from './VaultList';
import { useVaultActions } from './useVaultActions';
import { useVaultEditing } from './useVaultEditing';
import { useVaultItems } from './useVaultItems';
import { useVaultKeys } from './useVaultKeys';
import { useVaultMenus } from './useVaultMenus';
import { changedLabel, EMPTY_FIELDS, filterLogins } from './vaultText';

const select = (id: string) => navigate(vaultHash(id));

/** The vault while secrets are open. Everything here is gone the moment they lock. */
export function VaultView({ session }: { session: SecretSession }) {
  const { items, loaded, reload } = useVaultItems(session);
  const actions = useVaultActions({ session, reload });
  const routeId = vaultTarget(useRoute());
  const [query, setQuery] = useState('');
  const shown = useMemo(() => filterLogins(items, query), [items, query]);
  const { editing, start, startNew, cancel, save } = useVaultEditing(routeId, actions, select);

  const selected = items.find((i) => i.id === routeId) ?? shown[0] ?? null;
  const openMore = useVaultMenus({ items, actions, edit: start });
  useVaultKeys(selected, actions, !editing);

  const more = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => selected && openMore(selected, e),
    [selected, openMore],
  );

  return (
    <div className="vault">
      <div className="split">
        <VaultList
          items={shown}
          selectedId={editing?.id === null ? null : (selected?.id ?? null)}
          loaded={loaded}
          query={query}
          onQuery={setQuery}
          onSelect={select}
          onNew={startNew}
        />
        {editing ? (
          <LoginForm
            key={editing.id ?? 'new'}
            initial={editing.login ?? EMPTY_FIELDS}
            {...(editing.login && { meta: changedLabel(editing.login.updatedAt) })}
            onSave={save}
            onCancel={cancel}
          />
        ) : (
          selected && (
            <VaultDetail key={selected.id} item={selected} actions={actions} onMore={more} />
          )
        )}
      </div>
    </div>
  );
}
