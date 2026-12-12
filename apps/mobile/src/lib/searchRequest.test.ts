import { describe, expect, it } from 'vitest';
import { NO_FOUND, type SearchFound } from '@cache/core';
import { requestKey, visibleFound } from './searchRequest';

const answer = { results: [{ id: 'a' }], offline: false } as unknown as SearchFound;

describe('requestKey', () => {
  it('is nothing to ask for no words, or while "this workspace" is not known', () => {
    expect(requestKey('  ', 'main')).toBeNull();
    expect(requestKey('nas', undefined)).toBeNull();
  });
  it('tells a workspace from every workspace, and one query from another', () => {
    const keys = [requestKey('nas', 'main'), requestKey('nas', null), requestKey('nas2', 'main')];
    expect(new Set(keys).size).toBe(3);
  });
});

describe('visibleFound', () => {
  it('shows the held answer only while it is for what is asked now', () => {
    const key = requestKey('nas', 'main');
    expect(visibleFound({ key, found: answer }, key, NO_FOUND)).toBe(answer);
  });
  it('drops it after a scope or query change', () => {
    const held = { key: requestKey('nas', null), found: answer };
    expect(visibleFound(held, requestKey('nas', 'main'), NO_FOUND)).toBe(NO_FOUND);
    expect(visibleFound(held, requestKey('na', null), NO_FOUND)).toBe(NO_FOUND);
    expect(visibleFound(held, null, NO_FOUND)).toBe(NO_FOUND);
  });
});
