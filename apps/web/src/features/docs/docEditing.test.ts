import { describe, expect, it } from 'vitest';
import { History } from './docHistory';

describe('History', () => {
  const snap = (t: string) => ({ lines: [t], row: 0, col: 0 });
  it('groups typing in a burst, not structure', () => {
    const h = new History();
    h.record(snap('a'), true, 1000);
    h.record(snap('ab'), true, 1200);
    h.record(snap('abc'), false, 1300);
    expect(h.undo(snap('abcd'))).toEqual(snap('abc'));
    expect(h.undo(snap('abc'))).toEqual(snap('a'));
    expect(h.undo(snap('a'))).toBeNull();
    expect(h.redo(snap('a'))).toEqual(snap('abc'));
  });
});
