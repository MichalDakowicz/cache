import { isMacPlatform } from './shortcutLabel';

type Key = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'getModifierState'>;

/**
 * True when the key types one character. AltGr (reported as Ctrl+Alt on Windows) and Option on a
 * Mac make characters; Ctrl, Cmd and a plain Alt on other systems are shortcuts.
 */
export function typesChar(e: Key, mac = isMacPlatform()): boolean {
  if (e.key.length !== 1) return false;
  const altGr = e.getModifierState('AltGraph');
  if ((e.ctrlKey || e.metaKey) && !altGr) return false;
  return altGr || mac || !e.altKey;
}
