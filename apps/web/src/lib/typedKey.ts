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

type Combo = Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>;

/** The letter typed, or, on a layout without Latin letters (Cyrillic ф), the key it sits on. */
function isLetter(e: Pick<KeyboardEvent, 'key' | 'code'>, letter: string): boolean {
  if (/^[a-z]$/i.test(e.key)) return e.key.toLowerCase() === letter;
  return e.code === `Key${letter.toUpperCase()}`;
}

/** Ctrl A (Cmd A on a Mac, where Ctrl A moves to the line's start). */
export function isSelectAll(e: Combo, mac = isMacPlatform()): boolean {
  return (mac ? e.metaKey : e.ctrlKey) && !e.altKey && !e.shiftKey && isLetter(e, 'a');
}

/** Ctrl Z or Cmd Z. */
export function isUndo(e: Combo): boolean {
  return (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && isLetter(e, 'z');
}

/** Select all while the line is already wholly selected: the whole text is meant. */
export function asksForAll(
  e: Combo,
  { start, end }: { start: number; end: number },
  length: number,
  mac = isMacPlatform(),
): boolean {
  return isSelectAll(e, mac) && start === 0 && end === length;
}
