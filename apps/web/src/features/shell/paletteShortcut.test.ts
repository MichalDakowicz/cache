import { describe, expect, it } from 'vitest';
import { paletteShortcut, type KeyLike } from './paletteShortcut';

const key = (k: string, over: Partial<KeyLike> = {}): KeyLike => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  ...over,
});

describe('paletteShortcut', () => {
  it('Ctrl K and Cmd K are still plain search', () => {
    expect(paletteShortcut(key('k', { ctrlKey: true }), true, false)).toBe('search');
    expect(paletteShortcut(key('K', { metaKey: true }), true, true)).toBe('search');
  });

  it('Ctrl F opens the find palette on Windows and Linux, Cmd F on a Mac', () => {
    expect(paletteShortcut(key('f', { ctrlKey: true }), true, false)).toBe('find');
    expect(paletteShortcut(key('F', { metaKey: true }), true, true)).toBe('find');
  });

  it('leaves Ctrl F on a Mac to the text field and the Windows key alone', () => {
    expect(paletteShortcut(key('f', { ctrlKey: true }), true, true)).toBeNull();
    expect(paletteShortcut(key('f', { metaKey: true }), true, false)).toBeNull();
  });

  it('the single key F and modified variants are not the find shortcut', () => {
    expect(paletteShortcut(key('f'), true, false)).toBeNull();
    expect(paletteShortcut(key('f', { ctrlKey: true, shiftKey: true }), true, false)).toBeNull();
    expect(paletteShortcut(key('f', { ctrlKey: true, altKey: true }), true, false)).toBeNull();
  });

  it('does nothing on the lock screen', () => {
    expect(paletteShortcut(key('f', { ctrlKey: true }), false, false)).toBeNull();
    expect(paletteShortcut(key('k', { ctrlKey: true }), false, false)).toBeNull();
  });
});
