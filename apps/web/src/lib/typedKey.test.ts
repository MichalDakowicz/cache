import { describe, expect, it } from 'vitest';
import { asksForAll, isSelectAll, typesChar } from './typedKey';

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

describe('select all', () => {
  const a = (mods: Partial<Record<'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey', boolean>>) => ({
    key: 'a',
    code: 'KeyA',
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    ...mods,
  });

  it('is Ctrl+A, or Cmd+A on a Mac, and nothing with Alt (AltGr) or Shift', () => {
    expect(isSelectAll(a({ ctrlKey: true }), false)).toBe(true);
    expect(isSelectAll(a({ metaKey: true }), true)).toBe(true);
    expect(isSelectAll(a({ ctrlKey: true }), true)).toBe(false);
    expect(isSelectAll(a({ ctrlKey: true, altKey: true }), false)).toBe(false);
    expect(isSelectAll(a({ ctrlKey: true, shiftKey: true }), false)).toBe(false);
  });

  it('is the A key on a layout without Latin letters, not where a Latin layout moved A', () => {
    const ctrl = a({ ctrlKey: true });
    expect(isSelectAll({ ...ctrl, key: 'ф' }, false)).toBe(true);
    expect(isSelectAll({ ...ctrl, key: 'A' }, false)).toBe(true);
    // AZERTY: A sits on the KeyQ position, and Q on KeyA
    expect(isSelectAll({ ...ctrl, code: 'KeyQ' }, false)).toBe(true);
    expect(isSelectAll({ ...ctrl, key: 'q' }, false)).toBe(false);
  });

  it('means the whole text only once the line is wholly selected (an empty line is)', () => {
    const ctrl = a({ ctrlKey: true });
    expect(asksForAll(ctrl, { start: 2, end: 2 }, 5, false)).toBe(false);
    expect(asksForAll(ctrl, { start: 0, end: 3 }, 5, false)).toBe(false);
    expect(asksForAll(ctrl, { start: 0, end: 5 }, 5, false)).toBe(true);
    expect(asksForAll(ctrl, { start: 0, end: 0 }, 0, false)).toBe(true);
  });
});
