import { describe, expect, it } from 'vitest';
import { History } from './docHistory';

const snap = (text: string) => ({ lines: [text], row: 0, col: 0 });

describe('History.typed', () => {
  it('lets typing right after a structural step join that step', () => {
    const h = new History();
    h.record(snap('before'), false, 1000);
    h.typed(1000);
    h.record(snap('after cut'), true, 1200);
    expect(h.undo(snap('now'))).toEqual(snap('before'));
    expect(h.undo(snap('before'))).toBeNull();
  });

  it('starts a new step once typing paused', () => {
    const h = new History();
    h.record(snap('before'), false, 1000);
    h.typed(1000);
    h.record(snap('after cut'), true, 5000);
    expect(h.undo(snap('now'))).toEqual(snap('after cut'));
  });
});
