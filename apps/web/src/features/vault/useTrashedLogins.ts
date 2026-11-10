import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { listTrashedVaultItems } from '@cache/core';
import { toast } from '../../lib/toast';
import { openContextMenu, registerContextMenu } from '../../ui/menuStore';
import { secretsSession, useSecretsSession } from '../lock/secretsSession';
import { useSecretsProbe } from '../lock/secretsStore';
import { buildTrashedLoginActions } from './trashedLoginActions';
import { trashedLoginMenu } from './trashedLoginMenu';
import { nameOnly, type TrashedLogin } from './trashedLogins';

/**
 * The logins in the Trash, while secrets are open: names only, read through the session and cut
 * down at once. A device that opens secrets without asking gets them as the Trash opens, with no
 * visit to the vault first. Locked behind a password or biometrics, or outside the Trash, there
 * is nothing, and nothing says there could be.
 */
export function useTrashedLogins(inTrash: boolean) {
  const session = useSecretsSession();
  useSecretsProbe(inTrash);
  const active = inTrash && session !== null;
  const [list, setList] = useState<TrashedLogin[]>([]);
  const ticket = useRef(0);

  const reload = useCallback(async () => {
    const mine = ++ticket.current;
    const open = secretsSession();
    if (!open) return;
    try {
      const next = nameOnly(await listTrashedVaultItems(open));
      if (mine === ticket.current && secretsSession() === open) setList(next);
    } catch {
      if (mine === ticket.current && secretsSession() === open) toast('Could not load logins');
    }
  }, []);

  useEffect(() => {
    setList([]);
    if (active) void reload();
    return () => {
      ticket.current += 1;
    };
  }, [active, session, reload]);

  const actions = useMemo(
    () =>
      buildTrashedLoginActions({
        reload,
        removeLocal: (id) => setList((all) => all.filter((l) => l.id !== id)),
      }),
    [reload],
  );

  const latest = useRef({ list, actions });
  useEffect(() => {
    latest.current = { list, actions };
  });
  useEffect(
    () =>
      registerContextMenu('trashed-login', (el) => {
        const login = latest.current.list.find((l) => l.id === el.dataset.loginId);
        return login ? trashedLoginMenu(login, latest.current.actions) : [];
      }),
    [],
  );
  const onMore = useCallback((login: TrashedLogin, button: HTMLElement) => {
    const r = button.getBoundingClientRect();
    openContextMenu(trashedLoginMenu(login, latest.current.actions), r.left, r.bottom + 4);
  }, []);

  return { logins: active ? list : [], onMore, open: session !== null };
}
