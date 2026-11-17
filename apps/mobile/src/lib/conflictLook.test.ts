import type { Cell } from '@cache/core';
import { describe, expect, it } from 'vitest';
import { rowLook } from './conflictLook';

const cell = (over: Partial<Cell>): Cell => ({
  kind: 'same',
  shape: 'line',
  text: 'x',
  mark: '',
  done: false,
  pick: null,
  ...over,
});

describe('a row of the conflict view', () => {
  it('leaves an unchanged line plain and strikes a ticked item', () => {
    expect(rowLook(cell({}), false)).toEqual({
      tint: null,
      struck: false,
      faint: false,
      picked: false,
    });
    expect(rowLook(cell({ shape: 'item', done: true }), false)).toMatchObject({
      struck: true,
      faint: true,
    });
  });

  it('tints a changed line warn on this phone and good on the other device, with a tick', () => {
    expect(rowLook(cell({ kind: 'del', pick: 'a' }), false)).toMatchObject({
      tint: 'warn',
      picked: true,
    });
    expect(rowLook(cell({ kind: 'add', pick: 'b' }), false)).toMatchObject({
      tint: 'good',
      picked: true,
    });
  });

  it('drops the tint and the tick of a changed line that is taken out', () => {
    expect(rowLook(cell({ kind: 'add', pick: 'b' }), true)).toEqual({
      tint: null,
      struck: true,
      faint: true,
      picked: false,
    });
  });
});
