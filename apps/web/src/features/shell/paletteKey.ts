export type PaletteKeyAction =
  'move' | 'choose' | 'ask' | 'dismiss' | 'to-scope' | 'to-input' | null;

interface Key {
  key: string;
  shiftKey: boolean;
  /** The key went to a button of the scope switch, not to the field. */
  fromScope: boolean;
  /** The scope switch is on show (more than one workspace). */
  scopeShown: boolean;
}

/**
 * What a key does in the palette. In the field: arrows move, Enter opens, Tab asks, Shift+Tab goes
 * to the scope switch (when it is shown, else it asks as Tab does). On the switch's own buttons
 * Enter and Space press them (null: left to the button) and Tab or Shift+Tab goes back to the field.
 */
export function paletteKey({ key, shiftKey, fromScope, scopeShown }: Key): PaletteKeyAction {
  if (key === 'Escape') return 'dismiss';
  if (fromScope) return key === 'Tab' ? 'to-input' : null;
  if (key === 'ArrowDown' || key === 'ArrowUp') return 'move';
  if (key === 'Enter') return 'choose';
  if (key === 'Tab') return shiftKey && scopeShown ? 'to-scope' : 'ask';
  return null;
}
