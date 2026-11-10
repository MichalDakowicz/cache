import { useMemo, useRef } from 'react';
import {
  createVaultItem,
  restoreVaultItem,
  SecretsError,
  trashVaultItem,
  updateVaultItem,
  type SecretSession,
  type VaultItem,
} from '@cache/core';
import { copyPlain, copySecret } from '../../lib/clipboard';
import { toast } from '../../lib/toast';
import { secretsSession } from '../lock/secretsSession';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { changedFields, openableUrl, tidy, type LoginFields } from './vaultText';

/** Every action names a login by id and looks it up when it runs, never holding its values. */
export interface VaultActions {
  copyUsername: (id: string) => void;
  copyPassword: (id: string) => void;
  openSite: (id: string) => void;
  trash: (id: string) => void;
  /**
   * Creates (`id` null) or updates, sending only what differs from `before`, the snapshot the
   * edit started from. Resolves to the saved id, or null when nothing was saved.
   */
  save: (id: string | null, fields: LoginFields, before?: VaultItem) => Promise<string | null>;
}

interface Deps {
  session: SecretSession;
  items: VaultItem[];
  reload: () => Promise<void>;
  /** Takes a login out of the list at once, ahead of the server. */
  drop: (id: string) => void;
  /** The selection leaves a login that is going away. */
  leave: (id: string) => void;
}

const SERVER = 'Could not reach the server';

/** What the menu, the shortcuts and the detail buttons ask for; toasts carry only the drawn copy. */
export function useVaultActions(deps: Deps): VaultActions {
  const latest = useRef(deps);
  latest.current = deps;
  const trashing = useRef(new Set<string>());

  return useMemo<VaultActions>(() => {
    const live = () => secretsSession() === latest.current.session;
    /** The login as it is now, and only while secrets are open. */
    const find = (id: string) =>
      live() ? latest.current.items.find((i) => i.id === id) : undefined;
    const refused = () => toast('Allow clipboard access to copy');

    return {
      copyUsername: (id) => {
        const login = find(id);
        if (!login?.username) return;
        void copyPlain(login.username, 'Username copied').then((ok) => !ok && refused());
      },
      copyPassword: (id) => {
        const login = find(id);
        if (!login?.password) return;
        void copySecret(login.password, 'Password copied · clears in 30 s').then(
          (ok) => !ok && refused(),
        );
      },
      openSite: (id) => {
        const url = openableUrl(find(id)?.url ?? '');
        if (url) window.open(url, '_blank', 'noopener,noreferrer');
      },
      trash: (id) => {
        if (!find(id) || trashing.current.has(id)) return;
        trashing.current.add(id);
        latest.current.leave(id);
        latest.current.drop(id);
        void trashVaultItem(id)
          .then(
            async () => {
              await latest.current.reload();
              toast('Moved to trash · 30 days to undo', {
                undo: () => {
                  void restoreVaultItem(id).then(
                    () => latest.current.reload(),
                    () => toast(SERVER),
                  );
                },
              });
            },
            async () => {
              if (live()) toast(SERVER);
              await latest.current.reload();
            },
          )
          .finally(() => trashing.current.delete(id));
      },
      save: async (id, fields, before) => {
        if (!live()) return null;
        const next = tidy(fields);
        if (!next.title) return null;
        const patch = id && before ? changedFields(before, next) : null;
        if (patch && !Object.keys(patch).length) return id;
        try {
          const { session } = latest.current;
          const saved = id
            ? await updateVaultItem(session, id, patch ?? next)
            : await createVaultItem(session, next);
          await latest.current.reload();
          return saved.id;
        } catch (e) {
          // the session locking mid-save discards the edit silently; the board replaces the screen
          if (live()) toastSaveFailure(failKind(e));
          // a login trashed elsewhere is gone from the list once it is read again
          if (e instanceof SecretsError && e.code === 'not-found') await latest.current.reload();
          return null;
        }
      },
    };
  }, []);
}
