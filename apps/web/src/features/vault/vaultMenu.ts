import type { VaultItem } from '@cache/core';
import { item, type MenuItem } from '../../ui/menuStore';
import type { VaultActions } from './useVaultActions';
import { openableUrl } from './vaultText';

const SEPARATOR: MenuItem = { kind: 'separator' };

/**
 * Right-click and the More button share this menu, as drawn for a login. Copy username and
 * Open website only appear when the login has one to give. The one-time code and the password
 * generator join it with their own units. The items carry the login's id only: what they
 * act on is looked up when one is chosen, and only while secrets are open.
 */
export function vaultMenu(
  login: VaultItem,
  actions: VaultActions,
  edit: (id: string) => void,
): MenuItem[] {
  return [
    { kind: 'head', text: login.title },
    ...(login.username
      ? [item('copy', 'Copy username', 'Ctrl B', () => actions.copyUsername(login.id))]
      : []),
    ...(login.password
      ? [item('key', 'Copy password', 'Ctrl C', () => actions.copyPassword(login.id))]
      : []),
    ...(openableUrl(login.url)
      ? [item('globe', 'Open website', undefined, () => actions.openSite(login.id))]
      : []),
    SEPARATOR,
    item('edit', 'Edit', undefined, () => edit(login.id)),
    SEPARATOR,
    item('trash', 'Delete', 'Del', () => actions.trash(login.id), true),
  ];
}
