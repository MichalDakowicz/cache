import { useCallback, useEffect, useMemo, useState, type MouseEvent } from 'react';
import type { SecretSession } from '@cache/core';
import { navigate } from '../../lib/nav';
import { vaultHash, vaultTarget } from '../../lib/route';
import { useRoute } from '../../lib/useRoute';
import { closeContextMenu } from '../../ui/menuStore';
import { LoginForm } from './LoginForm';
import { VaultDetail } from './VaultDetail';
import { VaultList } from './VaultList';
import { useVaultActions } from './useVaultActions';
import { useVaultEditing } from './useVaultEditing';
import { useVaultItems } from './useVaultItems';
import { useVaultKeys } from './useVaultKeys';
import { useVaultMenus } from './useVaultMenus';
import { neighbourId, pickSelected } from './vaultSelection';
import { changedLabel, EMPTY_FIELDS, filterLogins } from './vaultText';

const select = (id: string) => navigate(vaultHash(id));

/** The vault while secrets are open. Everything here is gone the moment they lock. */
export function VaultView({ session }: { session: SecretSession }) {
  const { items, loaded, reload, drop } = useVaultItems(session);
  const routeId = vaultTarget(useRoute());
  const [query, setQuery] = useState('');
  const shown = useMemo(() => filterLogins(items, query), [items, query]);
  const selected = pickSelected(shown, routeId);

  // a login going to the trash hands the selection to its neighbour, so nothing else is picked
  const leave = useCallback(
    (id: string) => {
      if (routeId !== id) return;
      const next = neighbourId(shown, id);
      navigate(next ? vaultHash(next) : vaultHash());
    },
    [routeId, shown],
  );
  const actions = useVaultActions({ session, items, reload, drop, leave });
  const { editing, start, startNew, cancel, save } = useVaultEditing({
    routeId,
    items,
    loaded,
    actions,
    select,
  });
  const openMore = useVaultMenus({ items, actions, edit: start });
  useVaultKeys(selected?.id ?? null, actions, !editing);
  useEffect(() => closeContextMenu, []);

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
