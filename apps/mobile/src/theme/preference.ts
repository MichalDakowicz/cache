import { Appearance } from 'react-native';
import { createStore } from '../lib/store';
import { keyValue } from '../native/storage';

export type ThemePreference = 'system' | 'light' | 'dark';

const KEY = 'cache-theme';

export const themeStore = createStore<{ preference: ThemePreference }>({ preference: 'system' });

export function savedThemePreference(): ThemePreference {
  try {
    const saved = keyValue.getItem(KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    /* storage can be unavailable: follow the system */
  }
  return 'system';
}

/** `system` hands the choice back to Android; light and dark override it for this app only. */
export function applyThemePreference(preference: ThemePreference): void {
  themeStore.set({ preference });
  Appearance.setColorScheme(preference === 'system' ? 'unspecified' : preference);
}

export function setThemePreference(preference: ThemePreference): void {
  try {
    if (preference === 'system') keyValue.removeItem(KEY);
    else keyValue.setItem(KEY, preference);
  } catch {
    /* applies until the app closes */
  }
  applyThemePreference(preference);
}
