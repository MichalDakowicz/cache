import { describe, expect, it } from 'vitest';
import { typesChar } from './typedKey';

const key = (
  k: string,
  mods: Partial<Record<'ctrlKey' | 'metaKey' | 'altKey', boolean>> = {},
  gr = false,
) => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...mods,
  getModifierState: (m: string) => gr && m === 'AltGraph',
});

describe('typesChar', () => {
  it('takes plain characters and ignores named keys', () => {
    expect(typesChar(key('a'), false)).toBe(true);
    expect(typesChar(key('Enter'), false)).toBe(false);
  });

  it('leaves Ctrl, Cmd and Alt shortcuts alone', () => {
    expect(typesChar(key('b', { ctrlKey: true }), false)).toBe(false);
    expect(typesChar(key('b', { metaKey: true }), true)).toBe(false);
    expect(typesChar(key('b', { altKey: true }), false)).toBe(false);
  });

  it('takes AltGr characters (Ctrl+Alt on Windows), like the Polish ą', () => {
    expect(typesChar(key('ą', { ctrlKey: true, altKey: true }, true), false)).toBe(true);
  });

  it('leaves Meta alone even with AltGr, which Windows reports as Ctrl+Alt only', () => {
    expect(
      typesChar(key('\u0105', { metaKey: true, ctrlKey: true, altKey: true }, true), false),
    ).toBe(false);
  });

  it('takes Option characters on a Mac', () => {
    expect(typesChar(key('ą', { altKey: true }), true)).toBe(true);
    expect(typesChar(key('ą', { altKey: true, ctrlKey: true }), true)).toBe(false);
  });
});
