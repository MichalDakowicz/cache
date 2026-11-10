import { describe, expect, it } from 'vitest';
import { searchTerms, toTsQuery } from './query';

describe('toTsQuery', () => {
  it('makes the last word a prefix', () => {
    expect(toTsQuery('nas')).toBe('(nas:*)');
    expect(toTsQuery('nas disk')).toBe('(nas) & (disk:*)');
  });
  it('splits punctuation and keeps only letters and digits', () => {
    expect(toTsQuery('192.168.1.40')).toBe('(192 & 168 & 1 & 40:*)');
    expect(toTsQuery("x'); drop table notes;--")).toBe('(x) & (drop) & (table) & (notes:*)');
  });
  it('handles phrases, exclusion and or', () => {
    expect(toTsQuery('"pg dump" backup')).toBe('(pg <-> dump) & (backup:*)');
    expect(toTsQuery('"pg dump"')).toBe('(pg <-> dump)');
    expect(toTsQuery('nas -old')).toBe('(nas) & !(old)');
    expect(toTsQuery('nas or disk')).toBe('(nas) | (disk:*)');
  });
  it('treats unicode letters as words', () => {
    expect(toTsQuery('Zażółć gęś')).toBe('(zażółć) & (gęś:*)');
  });
  it('returns null when nothing is searchable', () => {
    expect(toTsQuery('')).toBeNull();
    expect(toTsQuery('  ...  ')).toBeNull();
    expect(toTsQuery('-old')).toBeNull();
  });
});

describe('searchTerms', () => {
  it('lists plain words once, without excluded ones', () => {
    expect(searchTerms('NAS nas -old "pg dump"')).toEqual(['nas', 'pg', 'dump']);
  });
});
