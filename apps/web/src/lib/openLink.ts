import { webLinks } from '@cache/core';

/** In a card or reading view a click opens; inside the editor it takes Ctrl (Cmd on Mac). */
export function opensOnClick(
  inEditor: boolean,
  e: { ctrlKey: boolean; metaKey: boolean },
): boolean {
  return !inEditor || e.ctrlKey || e.metaKey;
}

/** Ctrl+Enter, or Cmd+Enter on a Mac, opens the link under the caret. */
export function opensOnKey(e: { key: string; ctrlKey: boolean; metaKey: boolean }): boolean {
  return e.key === 'Enter' && (e.ctrlKey || e.metaKey);
}

export function openLink(url: string): void {
  const safe = webLinks.normalizeUrl(url);
  if (safe) window.open(safe, '_blank', 'noopener,noreferrer');
}
