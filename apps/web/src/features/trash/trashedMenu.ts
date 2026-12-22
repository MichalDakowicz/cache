import type { TrashedLogin } from '@cache/core';
import { item, type MenuItem } from '../../ui/menuStore';
import type { TrashedActions } from './trashedActions';

/** Restore and Delete forever, as for a note in the trash. No copy: it would be a secret. */
export function trashedMenu(entry: TrashedLogin, actions: TrashedActions): MenuItem[] {
  return [
    { kind: 'head', text: entry.title },
    item('archive', 'Restore', undefined, () => actions.restore(entry.id)),
    item('trash', 'Delete forever', undefined, () => actions.deleteForever(entry.id), true),
  ];
}
