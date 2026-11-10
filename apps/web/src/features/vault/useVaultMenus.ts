import { useCallback, useEffect, useRef, type MouseEvent } from 'react';
import type { VaultItem } from '@cache/core';
import { openContextMenu, registerContextMenu } from '../../ui/menuStore';
import type { VaultActions } from './useVaultActions';
import { vaultMenu } from './vaultMenu';

interface Options {
  items: VaultItem[];
  actions: VaultActions;
  edit: (login: VaultItem) => void;
}

/** Right-click on a row or the detail, and the More button, open the same menu. */
export function useVaultMenus({ items, actions, edit }: Options) {
  const latest = useRef({ items, actions, edit });
  useEffect(() => {
    latest.current = { items, actions, edit };
  });

  useEffect(
    () =>
      registerContextMenu('login', (el) => {
        const { items: all, actions: a, edit: e } = latest.current;
        const login = all.find((i) => i.id === el.dataset.id);
        return login ? vaultMenu(login, a, e) : [];
      }),
    [],
  );

  return useCallback((login: VaultItem, e: MouseEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const { actions: a, edit: ed } = latest.current;
    openContextMenu(vaultMenu(login, a, ed), box.left, box.bottom + 4);
  }, []);
}
