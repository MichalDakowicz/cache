import { useCallback, useEffect, useRef, useState } from 'react';
import type { VaultItem } from '@cache/core';
import { useAppEvent } from '../../lib/appEvents';
import { holdOpenWork } from '../../lib/openWork';
import { secretsSession } from '../lock/secretsSession';
import { keepsDraft } from './formAddress';
import type { VaultActions } from './useVaultActions';
import type { LoginFields } from './vaultText';

/** `id` null is a new login that has not been saved yet. */
export interface Editing {
  id: string | null;
  /** The snapshot the form starts from, and the edit is measured against. */
  login: VaultItem | null;
}

interface Deps {
  routeId: string | null;
  items: VaultItem[];
  actions: VaultActions;
  select: (id: string) => void;
  /** The address a new form lives at (see `newFormAddress`). */
  newAddress: string | null;
}

/** Keyboard users keep their place: the saved login's row, else the detail's heading. */
function focusSaved(id: string): void {
  // a phone hides the list while the login is open: skip what is not drawn
  const drawn = (el: HTMLElement) => el.getClientRects().length > 0;
  const row = [...document.querySelectorAll<HTMLElement>('.vault .row')].find(
    (r) => r.dataset.id === id && drawn(r),
  );
  const title = [...document.querySelectorAll<HTMLElement>('.vault .page-title')].find(drawn);
  (row ?? title)?.focus();
}

/**
 * Edit in place. The draft belongs to the form; this only says whether one is open. Going to
 * another login or pressing Esc drops it, and so does the screen going away when secrets lock.
 * A login trashed from another device leaves the form open: saving then offers a new login
 * (see the save action), so nothing typed is lost.
 */
export function useVaultEditing({ routeId, items, actions, select, newAddress }: Deps) {
  const [editing, setEditing] = useState<Editing | null>(null);
  const [refocus, setRefocus] = useState<string | null>(null);

  // opening an edit navigates to the login first; any other move leaves the draft behind
  const address = useRef(newAddress);
  useEffect(() => {
    address.current = newAddress;
  });
  useEffect(
    () => setEditing((now) => (now && keepsDraft(now.id, routeId, address.current) ? now : null)),
    [routeId],
  );

  // an open form is work a page reload would throw away
  const formOpen = editing !== null;
  useEffect(() => (formOpen ? holdOpenWork() : undefined), [formOpen]);

  useEffect(() => {
    if (!refocus || editing) return;
    setRefocus(null);
    focusSaved(refocus);
  }, [refocus, editing]);

  const cancel = useCallback(() => setEditing(null), []);
  useAppEvent('escape', cancel);

  const startNew = useCallback(() => setEditing({ id: null, login: null }), []);
  const start = useCallback(
    (id: string) => {
      const login = secretsSession() ? items.find((i) => i.id === id) : undefined;
      if (!login) return;
      // an explicit address, so the selection cannot drift under the form
      if (routeId !== id) select(id);
      setEditing({ id, login });
    },
    [routeId, items, select],
  );

  const save = useCallback(
    async (fields: LoginFields) => {
      if (!editing) return;
      const id = await actions.save(editing.id, fields, editing.login ?? undefined);
      if (!id) return;
      // the address first: a phone's new form lives at its own address, which no longer holds once it is saved
      if (editing.id === null) select(id);
      setEditing(null);
      setRefocus(id);
    },
    [editing, actions, select],
  );

  return { editing, start, startNew, cancel, save };
}
