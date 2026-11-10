import type { VaultItem } from '@cache/core';
import { item, type MenuItem } from '../../ui/menuStore';
import type { VaultActions } from './useVaultActions';
import { openableUrl } from './vaultText';

const SEPARATOR: MenuItem = { kind: 'separator' };

/**
 * Right-click and the More button share this menu, as drawn for a login. Copy username and
 * Open website only appear when the login has one to give. The one-time code and the password
 * generator join it with their own units.
 */
export function vaultMenu(
  login: VaultItem,
  actions: VaultActions,
  edit: (login: VaultItem) => void,
): MenuItem[] {
  return [
    { kind: 'head', text: login.title },
    ...(login.username
      ? [item('copy', 'Copy username', 'Ctrl B', () => actions.copyUsername(login))]
      : []),
    ...(login.password
      ? [item('key', 'Copy password', 'Ctrl C', () => actions.copyPassword(login))]
      : []),
    ...(openableUrl(login.url)
      ? [item('globe', 'Open website', undefined, () => actions.openSite(login))]
      : []),
    SEPARATOR,
    item('edit', 'Edit', undefined, () => edit(login)),
    SEPARATOR,
    item('trash', 'Delete', 'Del', () => actions.trash(login), true),
  ];
}
