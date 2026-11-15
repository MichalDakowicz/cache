export interface KeyLike {
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  key: string;
}

/**
 * Ctrl K (Cmd K) toggles the palette everywhere. Ctrl F (Cmd F on a Mac) opens it too, scoped to
 * the open note or doc when there is one. Neither does anything while the lock screen is up.
 */
export function paletteShortcut(
  e: KeyLike,
  unlocked: boolean,
  mac: boolean,
): 'search' | 'find' | null {
  if (!unlocked) return null;
  const key = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && key === 'k') return 'search';
  const primary = mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
  if (primary && !e.altKey && !e.shiftKey && key === 'f') return 'find';
  return null;
}
