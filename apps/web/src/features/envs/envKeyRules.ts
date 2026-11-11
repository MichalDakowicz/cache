export type EnvKeyAction = 'copy' | 'show' | 'rename' | 'delete';

export interface EnvKey {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  repeat: boolean;
  defaultPrevented: boolean;
}

/** What the page looks like at the moment of the key press. */
export interface EnvKeyScene {
  /** Focus is on a key line of the open file. */
  onLine: boolean;
  /** Focus is on the line itself, not on a button inside it (Space must stay a click there). */
  onLineItself: boolean;
  /** The app is unlocked and the secrets session is live. */
  live: boolean;
  /** The palette, a menu, a sheet or any other layer is open. */
  overlayOpen: boolean;
  /** A field is being typed in. */
  typing: boolean;
  /** Text is selected, so a plain copy must stay a plain copy. */
  textSelected: boolean;
}

/**
 * On the focused line: Ctrl C copies its value, Space shows or hides it, F2 renames the key, Del
 * removes it. Each is one deliberate press: a held key never repeats, and nothing fires behind a
 * layer, off a line, while typing, or while text is selected.
 */
export function envKeyAction(e: EnvKey, scene: EnvKeyScene): EnvKeyAction | null {
  if (e.repeat || e.defaultPrevented || e.shiftKey || e.altKey) return null;
  const { onLine, live, overlayOpen, typing, textSelected } = scene;
  if (!onLine || !live || overlayOpen || typing) return null;
  const mod = e.ctrlKey || e.metaKey;
  const key = e.key.toLowerCase();
  if (mod) return key === 'c' && !textSelected ? 'copy' : null;
  if (e.key === ' ') return scene.onLineItself ? 'show' : null;
  if (key === 'f2') return 'rename';
  if (key === 'delete') return 'delete';
  return null;
}
