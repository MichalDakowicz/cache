import { expect, it } from 'vitest';
import { menuKey, nextItem } from './menuKeys';

it('moves the highlight and wraps', () => {
  expect(nextItem('ArrowDown', -1, 3)).toBe(0);
  expect(nextItem('ArrowDown', 2, 3)).toBe(0);
  expect(nextItem('ArrowUp', -1, 3)).toBe(2);
  expect(nextItem('ArrowUp', 0, 3)).toBe(2);
  expect(nextItem('Home', 2, 3)).toBe(0);
  expect(nextItem('End', 0, 3)).toBe(2);
  expect(nextItem('a', 0, 3)).toBeNull();
  expect(nextItem('ArrowDown', -1, 0)).toBeNull();
});

const k = (
  key: string,
  o: Partial<Record<'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'isComposing', boolean>> = {},
) => ({
  key,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  isComposing: false,
  ...o,
});

it('decides what each key does to a menu without focus', () => {
  expect(menuKey(k('ArrowDown'), -1, 3)).toEqual({ do: 'move', to: 0 });
  expect(menuKey(k('Enter'), 1, 3)).toEqual({ do: 'pick' });
  expect(menuKey(k(' '), 1, 3)).toEqual({ do: 'pick' });
  expect(menuKey(k('Enter'), -1, 3)).toEqual({ do: 'take' });
  expect(menuKey(k('Escape'), -1, 3)).toEqual({ do: 'take' });
  expect(menuKey(k('a'), -1, 3)).toEqual({ do: 'pass' });
  expect(menuKey(k('Tab'), -1, 3)).toEqual({ do: 'pass' });
  expect(menuKey(k('Shift'), -1, 3)).toEqual({ do: 'ignore' });
});

it('passes modified and composing keys through', () => {
  expect(menuKey(k('c', { ctrlKey: true }), 0, 3)).toEqual({ do: 'pass' });
  expect(menuKey(k('ArrowRight', { shiftKey: true }), 0, 3)).toEqual({ do: 'pass' });
  expect(menuKey(k('ArrowDown', { altKey: true }), 0, 3)).toEqual({ do: 'pass' });
  expect(menuKey(k('Enter', { ctrlKey: true }), 0, 3)).toEqual({ do: 'pass' });
  expect(menuKey(k('Enter', { shiftKey: true }), 1, 3)).toEqual({ do: 'pick' });
  expect(menuKey(k(' ', { shiftKey: true }), -1, 3)).toEqual({ do: 'take' });
  expect(menuKey(k('ArrowDown', { isComposing: true }), 0, 3)).toEqual({ do: 'pass' });
});
