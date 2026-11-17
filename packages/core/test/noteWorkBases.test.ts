import { describe, expect, it } from 'vitest';
import { createBases } from '../src/noteWork/rows';

const { baseOf, remember: rememberBase } = createBases();

describe('bases', () => {
  it('hands back the version an item was read from', () => {
    const base = { updatedAt: 't1', body: 'text' };
    const note = rememberBase({ id: 'a' }, base);
    expect(baseOf(note)).toBe(base);
  });

  it('has none for a row that only exists as a queued create, or an unknown item', () => {
    expect(baseOf(rememberBase({ id: 'a' }, null))).toBeNull();
    expect(baseOf({ id: 'b' })).toBeNull();
    expect(baseOf(null)).toBeNull();
  });
});
