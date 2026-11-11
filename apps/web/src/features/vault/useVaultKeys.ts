import { useEffect, useRef } from 'react';
import { overlayOpen } from '../../lib/overlays';
import { lockState } from '../lock/lockStore';
import { secretsSession } from '../lock/secretsSession';
import type { VaultActions } from './useVaultActions';
import { vaultKeyAction, type VaultKeyScene } from './vaultKeyRules';

const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement && target.matches('input, textarea, select, [contenteditable]');

/**
 * Focus that is not in the way: the page itself, the vault, a closed menu's last button, and
 * the dock or a toast's button, which keep focus after a click. Fields are caught separately.
 */
function focusInVault(): boolean {
  const at = document.activeElement;
  return !at || at === document.body || !!at.closest('.vault, .ctx:not(.show), .dock, .toast');
}

/** On the selected login: Ctrl C copies the password, Ctrl B the username, Alt T the one-time
 * code, Del deletes. */
export function useVaultKeys(
  selectedId: string | null,
  hasCode: boolean,
  actions: VaultActions,
  enabled: boolean,
) {
  const latest = useRef({ selectedId, hasCode, actions, enabled });
  useEffect(() => {
    latest.current = { selectedId, hasCode, actions, enabled };
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const { selectedId: id, hasCode: code, actions: a, enabled: on } = latest.current;
      const scene: VaultKeyScene = {
        hasLogin: id !== null && on,
        hasCode: code,
        live: lockState().phase === 'open' && secretsSession() !== null,
        overlayOpen: overlayOpen(),
        focusInVault: focusInVault(),
        typing: typing(e.target),
        textSelected: String(getSelection() ?? '') !== '',
      };
      const action = vaultKeyAction(e, scene);
      if (!action || !id) return;
      if (action === 'copy-password') a.copyPassword(id);
      else if (action === 'copy-username') a.copyUsername(id);
      else if (action === 'copy-code') a.copyCode(id);
      else a.trash(id);
      e.preventDefault();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);
}
