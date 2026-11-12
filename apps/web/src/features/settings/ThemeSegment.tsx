import { useState } from 'react';
import { setThemePreference, themePreference, type ThemePreference } from '../../lib/theme';

const OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

/** This browser's theme; each browser keeps its own. */
export function ThemeSegment() {
  const [theme, setTheme] = useState(themePreference);
  return (
    <div className="seg" role="group" aria-label="Theme">
      {OPTIONS.map(({ value, label }) => (
        <button
          key={value}
          type="button"
          aria-pressed={theme === value}
          onClick={() => {
            setThemePreference(value);
            setTheme(value);
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
