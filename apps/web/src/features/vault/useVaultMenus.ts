import { useCallback, useEffect, useRef, type MouseEvent } from 'react';
import type { VaultItem } from '@cache/core';
import { openContextMenu, registerContextMenu, VAULT_MENU } from '../../ui/menuStore';
import type { VaultActions } from './useVaultActions';
import { vaultMenu } from './vaultMenu';
import { menuPops } from './vaultPopActions';

interface Options {
  items: VaultItem[];
  actions: VaultActions;
  edit: (id: string) => void;
}

/** Right-click on a row or the detail, and the More button, open the same menu. */
export function useVaultMenus({ items, actions, edit }: Options) {
  const latest = useRef({ items, actions, edit });
  useEffect(() => {
    latest.current = { items, actions, edit };
  });

  useEffect(
    () =>
      registerContextMenu(VAULT_MENU, (el) => {
        const { items: all, actions: a, edit: e } = latest.current;
        const login = all.find((i) => i.id === el.dataset.id);
        return login ? vaultMenu(login, a, e, menuPops) : [];
      }),
    [],
  );

  return useCallback((login: VaultItem, e: MouseEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const { actions: a, edit: ed } = latest.current;
    openContextMenu(vaultMenu(login, a, ed, menuPops), box.left, box.bottom + 4, VAULT_MENU);
  }, []);
}
