import { describe, expect, it } from 'vitest';
import { startBase } from './entryBase';

const a = { updatedAt: '1', body: 'a' };
const b = { updatedAt: '2', body: 'b' };

describe('startBase', () => {
  it('uses the opened row for a first editor with no draft', () => {
    expect(startBase(null, null, b)).toBe(b);
  });

  it('gives a restored draft the base it was typed on, not the newer row', () => {
    expect(startBase(null, { body: 'x', base: a }, b)).toBe(a);
  });

  it('gives a legacy draft no base rather than the newer row', () => {
    expect(startBase(null, { body: 'x', base: null }, b)).toBeNull();
  });

  it('never moves the base of text that is still pending', () => {
    expect(startBase({ base: a, pending: true }, null, b)).toBe(a);
  });

  it('takes the opened row once nothing is pending', () => {
    expect(startBase({ base: a, pending: false }, null, b)).toBe(b);
  });
});
