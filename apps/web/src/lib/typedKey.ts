import { isMacPlatform } from './shortcutLabel';

type Key = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'getModifierState'>;

/** Ctrl or Cmd held as a shortcut. Windows AltGr is Ctrl+Alt (never with Meta): that one types. */
export function isShortcut(
  e: Pick<KeyboardEvent, 'ctrlKey' | 'metaKey' | 'getModifierState'>,
): boolean {
  return e.metaKey || (e.ctrlKey && !e.getModifierState('AltGraph'));
}

/**
 * True when the key types one character. AltGr (reported as Ctrl+Alt on Windows) and Option on a
 * Mac make characters; Ctrl, Cmd and a plain Alt on other systems are shortcuts.
 */
export function typesChar(e: Key, mac = isMacPlatform()): boolean {
  if (e.key.length !== 1 || isShortcut(e)) return false;
  return e.getModifierState('AltGraph') || mac || !e.altKey;
}
