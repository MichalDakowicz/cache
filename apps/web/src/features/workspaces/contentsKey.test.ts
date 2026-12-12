import { describe, expect, it } from 'vitest';
import { contentsKey } from './contentsKey';

describe('contentsKey', () => {
  it('picks the focused radio on Enter, not the one checked before', () => {
    expect(contentsKey('Enter', 'move', 'trash')).toBe('trash');
    expect(contentsKey('Enter', 'trash', 'move')).toBe('move');
  });
  it('picks the focused radio on Space', () => {
    expect(contentsKey(' ', 'move', 'trash')).toBe('trash');
  });
  it('flips the pick on an arrow', () => {
    expect(contentsKey('ArrowDown', 'move', 'move')).toBe('trash');
    expect(contentsKey('ArrowUp', 'trash', 'trash')).toBe('move');
  });
  it('does nothing for Enter away from a radio, and for other keys', () => {
    expect(contentsKey('Enter', 'move', undefined)).toBeNull();
    expect(contentsKey('a', 'move', 'trash')).toBeNull();
  });
});
