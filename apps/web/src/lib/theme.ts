export type ThemePreference = 'system' | 'light' | 'dark';

const KEY = 'cache-theme';

export function themePreference(): ThemePreference {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    /* storage can be blocked */
  }
  return 'system';
}

/** `system` leaves data-theme off so the tokens follow prefers-color-scheme live. */
export function applyTheme(preference: ThemePreference): void {
  const root = document.documentElement;
  if (preference === 'system') root.removeAttribute('data-theme');
  else root.dataset.theme = preference;
}

export function setThemePreference(preference: ThemePreference): void {
  try {
    if (preference === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, preference);
  } catch {
    /* applies for this tab only */
  }
  applyTheme(preference);
}
