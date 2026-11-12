import { describe, expect, it } from 'vitest';
import { askHash, askPage } from './askRoute';

describe('askPage', () => {
  it('reads the address', () => {
    expect(askPage([])).toEqual({ page: 'empty' });
    expect(askPage(['find'])).toEqual({ page: 'find' });
    expect(askPage(['kept', 'k1'])).toEqual({ page: 'kept', id: 'k1' });
    expect(askPage(['abc'])).toEqual({ page: 'chat', id: 'abc' });
    expect(askPage(['kept'])).toEqual({ page: 'empty' });
  });

  it('builds the hashes', () => {
    expect(askHash.chat('a b')).toBe('#/ask/a%20b');
    expect(askHash.kept('k')).toBe('#/ask/kept/k');
    expect(askHash.empty()).toBe('#/ask');
  });
});
