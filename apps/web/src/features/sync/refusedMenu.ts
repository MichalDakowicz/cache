import type { SyncTable } from '@cache/core';
import { item, type MenuItem } from '../../ui/menuStore';
import { discardRow, tryAgain } from './refusedActions';

const SEPARATOR: MenuItem = { kind: 'separator' };

interface Actions {
  tryAgain: () => void;
  discard: (table: SyncTable, id: string) => void;
}

const live: Actions = {
  tryAgain: () => void tryAgain(),
  discard: (table, id) => void discardRow(table, id),
};

/** Try again and Discard, for an item whose edit the server refused. */
export function refusedItems(table: SyncTable, id: string, actions: Actions = live): MenuItem[] {
  return [
    item('refresh', 'Try again', undefined, actions.tryAgain),
    item('trash', 'Discard', undefined, () => actions.discard(table, id), true),
  ];
}

/**
 * An item's menu with Try again and Discard right under its heading while its edit is refused;
 * the menu as it is otherwise.
 */
export function withRefusedItems(
  menu: MenuItem[],
  refused: boolean,
  table: SyncTable,
  id: string,
  actions: Actions = live,
): MenuItem[] {
  const [head, ...rest] = menu;
  if (!refused || !head) return menu;
  return [head, ...refusedItems(table, id, actions), SEPARATOR, ...rest];
}
