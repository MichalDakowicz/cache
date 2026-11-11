import { describe, expect, it } from 'vitest';
import {
  allIncluded,
  pickableKeys,
  pickedBody,
  sideKey,
  splitPieces,
  toggled,
  type Change,
} from './splitPieces';

const changes = (mine: string, theirs: string): Change[] =>
  splitPieces(mine, theirs).flatMap((p) => ('change' in p ? [p.change] : []));

describe('splitPieces', () => {
  it('has no change when the texts agree', () => {
    expect(splitPieces('a\nb', 'a\nb')).toEqual([{ same: 'a' }, { same: 'b' }]);
  });

  it('pairs a replaced line and makes the extra lines a change of their own', () => {
    const mine = 'x\nRestore once\nz';
    const theirs = 'x\nRestore twice\nEvery quarter\nz';
    expect(changes(mine, theirs)).toEqual([
      { id: 0, mine: ['Restore once'], theirs: ['Restore twice'] },
      { id: 1, mine: [], theirs: ['Every quarter'] },
    ]);
  });

  it('reads a line only one side has as a one-sided change', () => {
    expect(changes('a', 'a\nb')).toEqual([{ id: 0, mine: [], theirs: ['b'] }]);
    expect(changes('a\nb', 'a')).toEqual([{ id: 0, mine: ['b'], theirs: [] }]);
  });

  it('numbers the changes in order', () => {
    expect(changes('a\nb\nc\nd', 'A\nb\nc\nD').map((c) => c.id)).toEqual([0, 1]);
  });
});

describe('picks', () => {
  const mine = 'Groceries\nOat milk\nCoffee beans\nLemons';
  const theirs = 'Groceries\nOat milk\nCoffee beans - dark\nEggs\nLemons';
  const pieces = splitPieces(mine, theirs);

  it('lists every side that has lines', () => {
    expect(pickableKeys(pieces)).toEqual(['m0', 't0', 't1']);
    expect(sideKey('theirs', 1)).toBe('t1');
  });

  it('keeps both sides of every change by default, this computer first', () => {
    expect(allIncluded(pieces, new Set())).toBe(true);
    expect(pickedBody(pieces, new Set())).toBe(
      'Groceries\nOat milk\nCoffee beans\nCoffee beans - dark\nEggs\nLemons',
    );
  });

  it('takes only the sides left in', () => {
    const out = new Set(['m0', 't1']);
    expect(allIncluded(pieces, out)).toBe(false);
    expect(pickedBody(pieces, new Set(['t0']))).toBe(
      'Groceries\nOat milk\nCoffee beans\nEggs\nLemons',
    );
    expect(pickedBody(pieces, out)).toBe('Groceries\nOat milk\nCoffee beans - dark\nLemons');
  });

  it('drops a change when neither side is in', () => {
    expect(pickedBody(pieces, new Set(['m0', 't0']))).toBe('Groceries\nOat milk\nEggs\nLemons');
    expect(pickedBody(pieces, new Set(['m0', 't0', 't1']))).toBe('Groceries\nOat milk\nLemons');
  });

  it('toggles a side in and out', () => {
    const one = toggled(new Set(), 't0');
    expect([...one]).toEqual(['t0']);
    expect(toggled(one, 't0').size).toBe(0);
  });
});
