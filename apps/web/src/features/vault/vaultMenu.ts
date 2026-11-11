import { isValidTotp, type VaultItem } from '@cache/core';
import { item, type MenuItem } from '../../ui/menuStore';
import type { VaultActions } from './useVaultActions';
import type { VaultPops } from './vaultPopActions';
import { openableUrl } from './vaultText';

const SEPARATOR: MenuItem = { kind: 'separator' };

/**
 * Right-click and the More button share this menu, as drawn for a login. Copy username and
 * Open website and Copy one-time code only appear when the login has one to give. The items carry
 * the login's id only: what they act on is looked up when one is chosen, and only while secrets are open, so a menu left in
 * memory never holds a password.
 */
export function vaultMenu(
  login: VaultItem,
  actions: VaultActions,
  edit: (id: string) => void,
  pops: VaultPops,
): MenuItem[] {
  const id = login.id;
  const title = login.title;
  const hasUsername = login.username !== '';
  const hasPassword = login.password !== '';
  const hasCode = isValidTotp(login.totp);
  const hasSite = openableUrl(login.url) !== null;
  return [
    { kind: 'head', text: title },
    ...(hasUsername
      ? [item('copy', 'Copy username', 'Ctrl B', () => actions.copyUsername(id))]
      : []),
    ...(hasPassword
      ? [item('key', 'Copy password', 'Ctrl C', () => actions.copyPassword(id))]
      : []),
    ...(hasCode ? [item('clock', 'Copy one-time code', 'Alt T', () => actions.copyCode(id))] : []),
    ...(hasSite ? [item('globe', 'Open website', undefined, () => actions.openSite(id))] : []),
    SEPARATOR,
    item('dice', 'Generate new password', undefined, () => pops.generate(id)),
    item('clock', 'Password history', undefined, () => pops.history(id)),
    item('edit', 'Edit', undefined, () => edit(id)),
    SEPARATOR,
    item('trash', 'Delete', 'Del', () => actions.trash(id), true),
  ];
}
