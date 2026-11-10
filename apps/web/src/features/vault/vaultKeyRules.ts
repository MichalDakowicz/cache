export type VaultKeyAction = 'copy-password' | 'copy-username' | 'copy-code' | 'trash';

export interface VaultKey {
  key: string;
  /** Physical key, for layouts where Alt changes the character (Alt T is a dagger on a Mac). */
  code?: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  repeat: boolean;
  defaultPrevented: boolean;
}

/** What the page looks like at the moment of the key press. */
export interface VaultKeyScene {
  /** A login is selected and the detail (not the edit form) is showing. */
  hasLogin: boolean;
  /** That login has a one-time code key. */
  hasCode: boolean;
  /** The app is unlocked and the secrets session is live. */
  live: boolean;
  /** The palette, a menu, a sheet or any other layer is open. */
  overlayOpen: boolean;
  /** Focus is on the page itself or inside the vault view. */
  focusInVault: boolean;
  /** A field is being typed in. */
  typing: boolean;
  /** Text is selected, so a plain copy must stay a plain copy. */
  textSelected: boolean;
}

/**
 * The browser owns Ctrl T (new tab), so the one-time code is Alt T everywhere. Flip this to
 * true on the desktop app (Electron), which can also take Ctrl T.
 */
export const CTRL_T_COPIES_CODE = false;

/**
 * Ctrl C copies the password, Ctrl B the username, Alt T the one-time code, Del deletes. Each is
 * one deliberate press: a held key never repeats, and nothing fires behind a layer, from outside
 * the vault, while typing, or while text is selected.
 */
export function vaultKeyAction(
  e: VaultKey,
  scene: VaultKeyScene,
  ctrlT: boolean = CTRL_T_COPIES_CODE,
): VaultKeyAction | null {
  if (e.repeat || e.defaultPrevented || e.shiftKey) return null;
  const { hasLogin, live, overlayOpen, focusInVault, typing, textSelected } = scene;
  if (!hasLogin || !live || overlayOpen || !focusInVault || typing || textSelected) return null;
  const key = e.key.toLowerCase();
  const mod = e.ctrlKey || e.metaKey;
  const isT = key === 't' || e.code === 'KeyT';
  if (e.altKey) return !mod && isT && scene.hasCode ? 'copy-code' : null;
  if (mod && key === 'c') return 'copy-password';
  if (mod && key === 'b') return 'copy-username';
  if (ctrlT && mod && key === 't' && scene.hasCode) return 'copy-code';
  if (!mod && key === 'delete') return 'trash';
  return null;
}
