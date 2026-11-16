import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { isValidTotp, type SecretSession } from '@cache/core';
import { navigate, replaceHash } from '../../lib/nav';
import { usePhone } from '../../lib/useMedia';
import { vaultHash, vaultTarget } from '../../lib/route';
import { useRoute } from '../../lib/useRoute';
import { closeContextMenu } from '../../ui/menuStore';
import { DetailPane } from './DetailPane';
import { NEW_LOGIN_ID, newFormAddress, staleNewAddress } from './formAddress';
import { LoginForm } from './LoginForm';
import { VaultDetail } from './VaultDetail';
import { VaultList } from './VaultList';
import { VaultPopovers } from './VaultPopovers';
import { useVaultActions } from './useVaultActions';
import { useVaultEditing } from './useVaultEditing';
import { useVaultItems } from './useVaultItems';
import { useVaultKeys } from './useVaultKeys';
import { useVaultMenus } from './useVaultMenus';
import { usePhonePane } from './usePhonePane';
import { toggleGenerator } from './vaultPopActions';
import { neighbourId, pickSelected } from './vaultSelection';
import { warnFor } from './warnLine';
import { changedLabel, EMPTY_FIELDS, filterLogins } from './vaultText';

const select = (id: string) => navigate(vaultHash(id));

/** The vault while secrets are open. Everything here is gone the moment they lock. */
export function VaultView({ session }: { session: SecretSession }) {
  const { items, loaded, reload, drop, show } = useVaultItems(session);
  const routeId = vaultTarget(useRoute());
  const [query, setQuery] = useState('');
  const shown = useMemo(() => filterLogins(items, query), [items, query]);
  const selected = pickSelected(shown, routeId);

  const phone = usePhone();
  // a login going to the trash hands the selection to its neighbour, so nothing else is picked;
  // on a phone the neighbour's detail would be a surprise: the list is what comes back
  const leave = useCallback(
    (id: string) => {
      if (routeId !== id) return;
      if (phone) return replaceHash(vaultHash());
      const next = neighbourId(shown, id);
      navigate(next ? vaultHash(next) : vaultHash());
    },
    [routeId, shown, phone],
  );
  const actions = useVaultActions({ session, items, reload, drop, show, leave, select });
  const { editing, start, startNew, cancel, save } = useVaultEditing({
    routeId,
    items,
    actions,
    select,
    newAddress: newFormAddress(phone),
  });
  const openMore = useVaultMenus({ items, actions, edit: start });
  const root = useRef<HTMLDivElement>(null);
  // on a phone the list and the open login take turns; a first-in-the-list nobody opened is not "open"
  const open = editing !== null || (routeId !== null && selected !== null);
  const { pane, back, listOnly } = usePhonePane({
    open,
    openId: editing ? editing.id : (selected?.id ?? null),
    listHash: vaultHash(),
    host: root,
    busy: editing !== null,
  });
  // a phone gives the new form its own history entry, so Back closes it and shows the list
  const newLogin = useCallback(() => {
    startNew();
    if (phone) navigate(vaultHash(NEW_LOGIN_ID));
  }, [startNew, phone]);
  // an address that says "new form" with no form open (cancelled, saved, reloaded) is left again
  const stale = staleNewAddress(routeId, editing !== null, phone);
  useEffect(() => {
    if (stale) back();
  }, [stale, back]);
  const backToList = useCallback(() => {
    cancel();
    if (routeId !== NEW_LOGIN_ID) back();
  }, [cancel, back, routeId]);
  // shortcuts act on the login in view, never on one the phone's list is hiding
  useVaultKeys(
    listOnly ? null : (selected?.id ?? null),
    !!selected && isValidTotp(selected.totp),
    actions,
    !editing,
  );
  const selectedId = selected?.id;
  const warn = useMemo(() => (selectedId ? warnFor(selectedId, items) : null), [selectedId, items]);
  useEffect(() => closeContextMenu, []);

  // arriving from the dock or a toast leaves focus there; the list is where shortcuts expect it
  useEffect(() => {
    if (!loaded) return;
    const at = document.activeElement;
    if (at && at !== document.body && !at.closest('.dock, .toast')) return;
    const list = root.current;
    list
      ?.querySelector<HTMLElement>('.row[aria-selected="true"], .row')
      ?.focus({ preventScroll: true });
  }, [loaded]);

  const more = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => selected && openMore(selected, e),
    [selected, openMore],
  );

  const generate = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => selected && toggleGenerator(selected.id, e.currentTarget),
    [selected],
  );

  return (
    <div className="vault" ref={root}>
      <div className="split" data-pane={pane}>
        <VaultList
          items={shown}
          selectedId={editing?.id === null ? null : (selected?.id ?? null)}
          loaded={loaded}
          query={query}
          onQuery={setQuery}
          onSelect={select}
          onNew={newLogin}
        />
        {(editing || selected) && (
          <DetailPane id={editing ? `edit-${editing.id ?? 'new'}` : (selected?.id ?? '')}>
            {editing ? (
              <LoginForm
                key={editing.id ?? 'new'}
                loginId={editing.id}
                initial={editing.login ?? EMPTY_FIELDS}
                {...(editing.login && { meta: changedLabel(editing.login.updatedAt) })}
                onSave={save}
                onCancel={cancel}
                onBack={backToList}
              />
            ) : (
              selected && (
                <VaultDetail
                  key={selected.id}
                  item={selected}
                  warn={warn}
                  actions={actions}
                  onMore={more}
                  onGenerate={generate}
                  onBack={back}
                />
              )
            )}
          </DetailPane>
        )}
      </div>
      <VaultPopovers session={session} items={items} actions={actions} />
    </div>
  );
}
