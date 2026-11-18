import { merge3 } from '../sync/index';
import { describe, expect, it } from 'vitest';
import {
  atDefaults,
  defaultExcluded,
  effectiveExcluded,
  pickableKeys,
  pickedBody,
  splitPieces,
  toggled,
  type Change,
} from './splitPieces';

const changes = (mine: string, theirs: string, base: string | null = null): Change[] =>
  splitPieces(mine, theirs, base).flatMap((p) => ('change' in p ? [p.change] : []));
const sides = (list: Change[]) => list.map(({ mine, theirs, by }) => ({ mine, theirs, by }));

describe('splitPieces without a base', () => {
  it('has no change when the texts agree', () => {
    expect(splitPieces('a\nb', 'a\nb')).toEqual([{ same: 'a' }, { same: 'b' }]);
  });

  it('pairs a replaced line and makes the extra lines a change of their own', () => {
    const mine = 'x\nRestore once\nz';
    const theirs = 'x\nRestore twice\nEvery quarter\nz';
    expect(sides(changes(mine, theirs))).toEqual([
      { mine: ['Restore once'], theirs: ['Restore twice'], by: 'both' },
      { mine: [], theirs: ['Every quarter'], by: 'both' },
    ]);
  });

  it('reads a line only one side has as a one-sided change', () => {
    expect(sides(changes('a', 'a\nb'))).toEqual([{ mine: [], theirs: ['b'], by: 'both' }]);
    expect(sides(changes('a\nb', 'a'))).toEqual([{ mine: ['b'], theirs: [], by: 'both' }]);
  });

  it('treats every change as a clash: both sides start in', () => {
    const pieces = splitPieces('a\nb', 'a\nB');
    expect(defaultExcluded(pieces).size).toBe(0);
    expect(atDefaults(pieces, new Set())).toBe(true);
  });
});

describe('splitPieces with the version both started from', () => {
  const base = 'T\nOat milk\nCoffee beans\nLemons';

  it('starts with only the changed side in, the old lines unticked but still pickable', () => {
    const mine = 'T\nOat milk\nCoffee beans - dark\nLemons';
    const theirs = 'T\nOat milk\nCoffee beans\nEggs\nLemons';
    const pieces = splitPieces(mine, theirs, base);
    const list = changes(mine, theirs, base);
    expect(sides(list)).toEqual([
      { mine: ['Coffee beans - dark'], theirs: ['Coffee beans'], by: 'mine' },
      { mine: [], theirs: ['Eggs'], by: 'theirs' },
    ]);
    const off = defaultExcluded(pieces);
    expect([...off]).toEqual([list[0]?.keys.theirs, list[1]?.keys.mine]);
    expect(pickableKeys(pieces)).toContain(list[0]?.keys.theirs);
    expect(pickedBody(pieces, off)).toBe('T\nOat milk\nCoffee beans - dark\nEggs\nLemons');
  });

  it('starts a clash with both sides in, this computer first', () => {
    const pieces = splitPieces('a\nX', 'a\nY', 'a\nb');
    expect(changes('a\nX', 'a\nY', 'a\nb')[0]?.by).toBe('both');
    expect(defaultExcluded(pieces).size).toBe(0);
    expect(pickedBody(pieces, defaultExcluded(pieces))).toBe('a\nX\nY');
  });

  it('does not bring back a line one side deleted and the other left alone', () => {
    const pieces = splitPieces('a\nb', 'a\nx\nb2', 'a\nx\nb');
    expect(pickedBody(pieces, defaultExcluded(pieces))).toBe('a\nb2');
  });

  // "Keep both changes" is these defaults, which is the line merge for ordinary edits
  const cases: [string, string, string, string][] = [
    ['an edit each in different places', 'a\nb\nc', 'a\nB\nc', 'a\nb\nC'],
    ['edits in neighbouring lines', 'a\nb\nc\nd', 'a\nB\nc\nd', 'a\nb\nC\nd'],
    ['an addition and an edit', 'a\nb', 'a\nb\nc', 'A\nb'],
    ['a deletion and an edit beside it', 'a\nx\nb', 'a\nb', 'a\nx\nB'],
    ['a line replaced by two', 'a\nb\nc', 'a\nb1\nb2\nc', 'a\nb\nC'],
    ['a clash', 'a\nb\nc', 'a\nX\nc', 'a\nY\nc'],
    ['a clash, this computer longer', 'a\nb\nc', 'a\nX1\nX2\nc', 'a\nY\nc'],
    ['a clash, the other longer', 'a\nb\nc', 'a\nX\nc', 'a\nY1\nY2\nc'],
    ['a clash against a deletion', 'a\nb\nc\nd', 'a\nX1\nX2\nd', 'a\nd'],
    ['the same edit on both sides', 'a\nb', 'a\nB', 'a\nB'],
    [
      'a checklist ticked on one side, an item added on the other',
      'T\n- [ ] Oat\n- [ ] Rice',
      'T\n- [ ] Oat\n- [x] Rice',
      'T\n- [ ] Oat\n- [ ] Rice\n- [ ] Eggs',
    ],
    ['an edit on one side only', 'a\nb', 'a\nB', 'a\nb'],
  ];
  for (const [name, b, m, t] of cases) {
    it(`gives what the line merge gives: ${name}`, () => {
      const pieces = splitPieces(m, t, b);
      expect(pickedBody(pieces, defaultExcluded(pieces))).toBe(merge3(b, m, t).text);
    });
  }
});

describe('picks', () => {
  const base = 'Groceries\nOat milk\nCoffee beans\nLemons';
  const mine = 'Groceries\nOat milk\nCoffee beans - dark\nLemons';
  const theirs = 'Groceries\nOat milk\nCoffee beans\nEggs\nLemons';
  const pieces = splitPieces(mine, theirs, base);
  const [first, second] = changes(mine, theirs, base);
  const key = {
    mineDark: first?.keys.mine as string,
    oldBeans: first?.keys.theirs as string,
    eggs: second?.keys.theirs as string,
  };

  it('keeps the changed sides by default, and only what differs from that is a pick', () => {
    expect(atDefaults(pieces, new Set())).toBe(true);
    expect(atDefaults(pieces, new Set([key.oldBeans]))).toBe(false);
  });

  it('takes a side that started out left, or leaves one that started in', () => {
    const both = effectiveExcluded(pieces, new Set([key.oldBeans]));
    expect(pickedBody(pieces, both)).toBe(
      'Groceries\nOat milk\nCoffee beans - dark\nCoffee beans\nEggs\nLemons',
    );
    const noEggs = effectiveExcluded(pieces, new Set([key.eggs]));
    expect(pickedBody(pieces, noEggs)).toBe('Groceries\nOat milk\nCoffee beans - dark\nLemons');
  });

  it('drops a change when neither side is in', () => {
    const flipped = new Set([key.mineDark, key.eggs]);
    expect(pickedBody(pieces, effectiveExcluded(pieces, flipped))).toBe(
      'Groceries\nOat milk\nLemons',
    );
  });

  it('toggles a side in and out', () => {
    const one = toggled(new Set(), 'k');
    expect([...one]).toEqual(['k']);
    expect(toggled(one, 'k').size).toBe(0);
  });

  it('keeps a pick on its own lines when the text moves, and drops it when they change', () => {
    const flipped = new Set([key.oldBeans]);
    // a line is added above: the pick still names the same old line
    const moved = splitPieces(`New\n${mine}`, `New\n${theirs}`, `New\n${base}`);
    const movedBeans = changes(`New\n${mine}`, `New\n${theirs}`, `New\n${base}`)[0]?.keys.theirs;
    expect(movedBeans).toBe(key.oldBeans);
    expect(atDefaults(moved, flipped)).toBe(false);
    // the lines it named are edited: nothing is picked any more
    const edited = splitPieces(mine, 'Groceries\nOat milk\nCoffee beans!\nLemons', base);
    expect(atDefaults(edited, flipped)).toBe(true);
  });

  it("keeps a stretch together: all of this computer's lines, then all of the other's", () => {
    const pieces = splitPieces('a\nX1\nX2\nc', 'a\nY\nc', 'a\nb\nc');
    expect(pickedBody(pieces, new Set())).toBe('a\nX1\nX2\nY\nc');
  });

  it('drops a pick rather than moving it when a change appears before it', () => {
    const before = changes('a\nb\nc', 'a\nb\nc\nX', 'a\nb\nc')[0]?.keys;
    const after = changes('a\nZ\nb\nc', 'a\nb\nc\nX', 'a\nb\nc');
    expect(after[1]?.keys.theirs).not.toBe(before?.theirs);
  });

  it('names an empty side apart from a single blank line', () => {
    const add = changes('a', 'a\nb', 'a')[0];
    const blank = changes('a\n', 'a\nb', 'a')[0];
    expect(add?.keys.mine).not.toBe(blank?.keys.mine);
  });

  it('tells equal changes apart by which one they are', () => {
    const list = changes('a\nx\nb\nx', 'a\ny\nb\ny', 'a\nz\nb\nz');
    expect(list[0]?.keys.mine).not.toBe(list[1]?.keys.mine);
  });
});
