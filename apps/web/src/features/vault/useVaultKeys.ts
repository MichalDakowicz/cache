import { useEffect, useRef } from 'react';
import type { VaultItem } from '@cache/core';
import { isContextMenuOpen } from '../../ui/menuStore';
import { lockState } from '../lock/lockStore';
import type { VaultActions } from './useVaultActions';

const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement && target.matches('input, textarea, select, [contenteditable]');

/**
 * On the selected login: Ctrl C copies the password, Ctrl B the username, Del deletes. Never
 * while text is selected (a plain copy must stay a plain copy) or a field has focus.
 */
export function useVaultKeys(selected: VaultItem | null, actions: VaultActions, enabled: boolean) {
  const latest = useRef({ selected, actions, enabled });
  useEffect(() => {
    latest.current = { selected, actions, enabled };
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const { selected: login, actions: a, enabled: on } = latest.current;
      if (!login || !on || e.defaultPrevented || e.altKey || e.shiftKey) return;
      if (lockState().phase !== 'open' || isContextMenuOpen() || typing(e.target)) return;
      if (String(getSelection() ?? '')) return;
      const key = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;
      if (mod && key === 'c') a.copyPassword(login);
      else if (mod && key === 'b') a.copyUsername(login);
      else if (!mod && key === 'delete') a.trash(login);
      else return;
      e.preventDefault();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);
}
