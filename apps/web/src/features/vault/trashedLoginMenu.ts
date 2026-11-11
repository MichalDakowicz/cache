import { item, type MenuItem } from '../../ui/menuStore';
import type { TrashedLogin } from './trashedLogins';
import type { TrashedLoginActions } from './trashedLoginActions';

/** Restore and Delete forever, as for a note in the trash. No copy: it would be a secret. */
export function trashedLoginMenu(login: TrashedLogin, actions: TrashedLoginActions): MenuItem[] {
  return [
    { kind: 'head', text: login.title },
    item('archive', 'Restore', undefined, () => actions.restore(login.id)),
    item('trash', 'Delete forever', undefined, () => actions.deleteForever(login.id), true),
  ];
}
