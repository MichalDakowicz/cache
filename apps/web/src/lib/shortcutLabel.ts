export const isMacPlatform = (
  platform = typeof navigator === 'undefined' ? '' : navigator.platform,
): boolean => /mac/i.test(platform);

/** How a shortcut is shown: the modifier as a symbol (⌘ on a Mac, ⌃ elsewhere), then the key. */
export function shortcutLabel(key: string, mac = isMacPlatform()): string {
  return `${mac ? '⌘' : '⌃'} ${key}`;
}
