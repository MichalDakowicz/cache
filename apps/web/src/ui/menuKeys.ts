/** The highlighted item after an arrow, Home or End key; null for any other key. `at` is -1 before the first move. */
export function nextItem(key: string, at: number, count: number): number | null {
  if (!count) return null;
  if (key === 'ArrowDown') return (at + 1) % count;
  if (key === 'ArrowUp') return at < 0 ? count - 1 : (at - 1 + count) % count;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return null;
}

export type MenuKey =
  | { do: 'ignore' }
  | { do: 'move'; to: number }
  | { do: 'pick' }
  /** Closes the menu and keeps the key from the text. */
  | { do: 'take' }
  /** Closes the menu and lets the key go on to the text. */
  | { do: 'pass' };

interface KeyLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  isComposing: boolean;
}

const MODIFIERS = ['Shift', 'Control', 'Alt', 'Meta'];

/** What a key does to a text menu that has no focus (it was opened by the mouse over the text). */
export function menuKey(e: KeyLike, at: number, count: number): MenuKey {
  if (MODIFIERS.includes(e.key)) return { do: 'ignore' };
  if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return { do: 'pass' };
  if (e.key === 'Enter' || e.key === ' ') return at >= 0 ? { do: 'pick' } : { do: 'take' };
  if (e.shiftKey) return { do: 'pass' };
  const to = nextItem(e.key, at, count);
  if (to !== null) return { do: 'move', to };
  return e.key === 'Escape' ? { do: 'take' } : { do: 'pass' };
}
