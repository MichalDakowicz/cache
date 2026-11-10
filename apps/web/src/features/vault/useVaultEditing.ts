import { useCallback, useEffect, useState } from 'react';
import type { VaultItem } from '@cache/core';
import { useAppEvent } from '../../lib/appEvents';
import { secretsSession } from '../lock/secretsSession';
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
  loaded: boolean;
  actions: VaultActions;
  select: (id: string) => void;
}

/** Keyboard users keep their place: the saved login's row, else the detail's heading. */
function focusSaved(id: string): void {
  const row = [...document.querySelectorAll<HTMLElement>('.vault .row')].find(
    (r) => r.dataset.id === id,
  );
  (row ?? document.querySelector<HTMLElement>('.vault .page-title'))?.focus();
}

/**
 * Edit in place. The draft belongs to the form; this only says whether one is open. Going to
 * another login, pressing Esc, or the login going to the trash drops it, and so does the
 * screen going away when secrets lock.
 */
export function useVaultEditing({ routeId, items, loaded, actions, select }: Deps) {
  const [editing, setEditing] = useState<Editing | null>(null);
  const [refocus, setRefocus] = useState<string | null>(null);

  // opening an edit navigates to the login first; any other move leaves the draft behind
  useEffect(() => setEditing((now) => (now && now.id === routeId ? now : null)), [routeId]);

  // a login trashed from anywhere cannot be saved onto
  useEffect(() => {
    if (loaded && editing?.id && !items.some((i) => i.id === editing.id)) setEditing(null);
  }, [loaded, items, editing]);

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
      setEditing(null);
      setRefocus(id);
      if (editing.id === null) select(id);
    },
    [editing, actions, select],
  );

  return { editing, start, startNew, cancel, save };
}
