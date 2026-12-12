import { describe, expect, it } from 'vitest';
import { NO_FILTER, type NoteFilter } from '@cache/core';
import { keepTag } from './tagFilter';

const on: NoteFilter = { kind: 'all', tag: 'homelab' };

describe('keepTag', () => {
  it('keeps the filter while its chip is in the row', () => {
    expect(keepTag(on, ['homelab', 'ideas'])).toBe(on);
  });
  it('clears it when the chip left', () => {
    expect(keepTag(on, ['ideas'])).toBe(NO_FILTER);
    expect(keepTag(on, [])).toBe(NO_FILTER);
  });
  it('leaves a filter with no tag alone', () => {
    expect(keepTag(NO_FILTER, [])).toBe(NO_FILTER);
  });
});
