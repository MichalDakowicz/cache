import type { DeleteContents } from '@cache/core';

/**
 * The pick a key makes in the delete sheet's two radios: an arrow flips it, Enter or Space picks
 * the radio that has focus (never the one that was checked before). Null: not a pick.
 */
export function contentsKey(
  key: string,
  checked: DeleteContents,
  focused: DeleteContents | undefined,
): DeleteContents | null {
  if (key.startsWith('Arrow')) return checked === 'move' ? 'trash' : 'move';
  if ((key === 'Enter' || key === ' ') && focused) return focused;
  return null;
}
