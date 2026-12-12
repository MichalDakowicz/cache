import { describe, expect, it } from 'vitest';
import { paletteKey } from './paletteKey';

const press = (key: string, over: Partial<Parameters<typeof paletteKey>[0]> = {}) =>
  paletteKey({ key, shiftKey: false, fromScope: false, scopeShown: true, ...over });

describe('paletteKey', () => {
  it('opens the result on Enter in the field', () => {
    expect(press('Enter')).toBe('choose');
  });
  it('leaves Enter and Space to the focused scope button', () => {
    expect(press('Enter', { fromScope: true })).toBeNull();
    expect(press(' ', { fromScope: true })).toBeNull();
  });
  it('keeps Tab meaning Ask', () => {
    expect(press('Tab')).toBe('ask');
  });
  it('reaches the scope switch with Shift+Tab from the field', () => {
    expect(press('Tab', { shiftKey: true })).toBe('to-scope');
  });
  it('still asks on Shift+Tab when there is no switch to reach', () => {
    expect(press('Tab', { shiftKey: true, scopeShown: false })).toBe('ask');
  });
  it('goes back to the field from the switch with Tab', () => {
    expect(press('Tab', { fromScope: true })).toBe('to-input');
    expect(press('Tab', { fromScope: true, shiftKey: true })).toBe('to-input');
  });
  it('closes on Escape from anywhere', () => {
    expect(press('Escape')).toBe('dismiss');
    expect(press('Escape', { fromScope: true })).toBe('dismiss');
  });
  it('moves the selection with the arrows in the field only', () => {
    expect(press('ArrowDown')).toBe('move');
    expect(press('ArrowUp', { fromScope: true })).toBeNull();
  });
});
