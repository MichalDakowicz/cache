import { useCallback, useEffect, useState } from 'react';
import type { VaultItem } from '@cache/core';
import { useAppEvent } from '../../lib/appEvents';
import type { VaultActions } from './useVaultActions';
import type { LoginFields } from './vaultText';

/** `id` null is a new login that has not been saved yet. */
export interface Editing {
  id: string | null;
  /** What the form starts from. */
  login: VaultItem | null;
}

/**
 * Edit in place. The draft belongs to the form; this only says whether one is open. Going to
 * another login or pressing Esc drops it, and so does the screen going away when secrets lock.
 */
export function useVaultEditing(
  routeId: string | null,
  actions: VaultActions,
  select: (id: string) => void,
) {
  const [editing, setEditing] = useState<Editing | null>(null);

  // opening an edit navigates to the login first; any other move leaves the draft behind
  useEffect(() => setEditing((now) => (now && now.id === routeId ? now : null)), [routeId]);

  const cancel = useCallback(() => setEditing(null), []);
  useAppEvent('escape', cancel);

  const startNew = useCallback(() => setEditing({ id: null, login: null }), []);
  const start = useCallback(
    (login: VaultItem) => {
      // an explicit address, so the selection cannot drift under the form
      if (routeId !== login.id) select(login.id);
      setEditing({ id: login.id, login });
    },
    [routeId, select],
  );

  const save = useCallback(
    async (fields: LoginFields) => {
      if (!editing) return;
      const id = await actions.save(editing.id, fields, editing.login ?? undefined);
      if (!id) return;
      setEditing(null);
      if (editing.id === null) select(id);
    },
    [editing, actions, select],
  );

  return { editing, start, startNew, cancel, save };
}
