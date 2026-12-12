import { describe, expect, it } from 'vitest';
import { decideDelete } from './deleteCheck';

describe('decideDelete', () => {
  it('goes ahead when the count is what the card showed', () => {
    expect(decideDelete(12, 12)).toBe('go');
  });
  it('asks again when notes arrived or left while the card was open', () => {
    expect(decideDelete(12, 13)).toBe('ask');
    expect(decideDelete(12, 3)).toBe('ask');
  });
  it('deletes at once when the workspace has emptied meanwhile', () => {
    expect(decideDelete(12, 0)).toBe('quick');
  });
  it('asks when an empty-looking workspace now has something in it', () => {
    expect(decideDelete(0, 2)).toBe('ask');
  });
});
