import {
  deleteVaultItem,
  deleteVaultItemOnLeave,
  listTrashedVaultItems,
  nameOnly,
  restoreVaultItem,
  trashVaultItem,
  type TrashedLogin,
} from '@cache/core';
import { useSecretsProbe } from '../lock/secretsStore';
import { useTrashed, type TrashedSource } from '../trash/useTrashed';

/** The logins in the Trash, cut down to their names as soon as they are read. */
export const trashedLogins: TrashedSource<TrashedLogin> = {
  read: async (session) => ({
    items: nameOnly(await listTrashedVaultItems(session)),
    partial: false,
  }),
  tables: ['vault_items'],
  failed: 'Could not load logins',
  ctx: 'trashed-login',
  moves: ({ id }) => ({
    restore: () => restoreVaultItem(id),
    retrash: () => trashVaultItem(id),
    remove: () => deleteVaultItem(id),
    removeOnLeave: () => deleteVaultItemOnLeave(id),
    restored: 'Moved back to vault',
  }),
};

export function useTrashedLogins(inTrash: boolean) {
  useSecretsProbe(inTrash);
  return useTrashed(inTrash, trashedLogins);
}
