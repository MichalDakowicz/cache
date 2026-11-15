import { describe, expect, it } from 'vitest';
import { isMacPlatform, shortcutLabel } from './shortcutLabel';

describe('shortcutLabel', () => {
  it('shows the command symbol on a Mac and the control symbol elsewhere', () => {
    expect(shortcutLabel('K', true)).toBe('⌘ K');
    expect(shortcutLabel('K', false)).toBe('⌃ K');
  });

  it('reads the platform the same way the shortcuts do', () => {
    expect(isMacPlatform('MacIntel')).toBe(true);
    expect(isMacPlatform('Win32')).toBe(false);
    expect(isMacPlatform('Linux x86_64')).toBe(false);
  });
});
