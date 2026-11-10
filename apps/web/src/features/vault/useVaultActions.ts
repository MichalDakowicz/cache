import { useMemo, useRef } from 'react';
import {
  createVaultItem,
  restoreVaultItem,
  trashVaultItem,
  updateVaultItem,
  type SecretSession,
  type VaultItem,
} from '@cache/core';
import { copySecret } from '../../lib/clipboard';
import { toast } from '../../lib/toast';
import { secretsSession } from '../lock/secretsSession';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { openableUrl, sameFields, tidy, type LoginFields } from './vaultText';

export interface VaultActions {
  copyUsername: (item: VaultItem) => void;
  copyPassword: (item: VaultItem) => void;
  openSite: (item: VaultItem) => void;
  trash: (item: VaultItem) => void;
  /** Creates (`id` null) or updates. Resolves to the saved id, or null when nothing was saved. */
  save: (id: string | null, fields: LoginFields, before?: VaultItem) => Promise<string | null>;
}

interface Deps {
  session: SecretSession;
  reload: () => Promise<void>;
}

/** What the menu, the shortcuts and the detail buttons ask for; toasts carry only the drawn copy. */
export function useVaultActions({ session, reload }: Deps): VaultActions {
  const latest = useRef({ session, reload });
  latest.current = { session, reload };

  return useMemo<VaultActions>(() => {
    const live = () => secretsSession() === latest.current.session;

    return {
      copyUsername: (item) => {
        if (!item.username) return;
        navigator.clipboard.writeText(item.username).then(
          () => toast('Username copied'),
          () => toast('Allow clipboard access to copy'),
        );
      },
      copyPassword: (item) => {
        if (!item.password) return;
        void copySecret(item.password, 'Password copied · clears in 30 s').then((copied) => {
          if (!copied) toast('Allow clipboard access to copy');
        });
      },
      openSite: (item) => {
        const url = openableUrl(item.url);
        if (url) window.open(url, '_blank', 'noopener,noreferrer');
      },
      trash: (item) => {
        void trashVaultItem(item.id).then(
          async () => {
            await latest.current.reload();
            toast('Moved to trash · 30 days to undo', {
              undo: () => {
                void restoreVaultItem(item.id).then(
                  () => latest.current.reload(),
                  (e: unknown) => live() && toastSaveFailure(failKind(e)),
                );
              },
            });
          },
          (e: unknown) => live() && toastSaveFailure(failKind(e)),
        );
      },
      save: async (id, fields, before) => {
        const next = tidy(fields);
        if (!next.title) return null;
        if (id && before && sameFields(before, next)) return id;
        try {
          const saved = id
            ? await updateVaultItem(latest.current.session, id, next)
            : await createVaultItem(latest.current.session, next);
          await latest.current.reload();
          return saved.id;
        } catch (e) {
          // the session locking mid-save discards the edit silently; the board replaces the screen
          if (live()) toastSaveFailure(failKind(e));
          return null;
        }
      },
    };
  }, []);
}
