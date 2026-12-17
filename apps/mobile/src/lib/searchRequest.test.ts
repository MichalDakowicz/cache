import { describe, expect, it } from 'vitest';
import { NO_FOUND, type SearchFound } from '@cache/core';
import { requestKey, visibleFound } from './searchRequest';

const here = (workspace: string | null, folder: string | null = null) => ({ workspace, folder });
const answer = { results: [{ id: 'a' }], offline: false } as unknown as SearchFound;

describe('requestKey', () => {
  it('is nothing to ask for no words, or while "this workspace" is not known', () => {
    expect(requestKey('  ', here('main'))).toBeNull();
    expect(requestKey('nas', undefined)).toBeNull();
  });
  it('tells a workspace from every workspace, a folder from its workspace, and one query from another', () => {
    const keys = [
      requestKey('nas', here('main')),
      requestKey('nas', here(null)),
      requestKey('nas2', here('main')),
      requestKey('nas', here('main', 'maths')),
    ];
    expect(new Set(keys).size).toBe(4);
  });
});

describe('visibleFound', () => {
  it('shows the held answer only while it is for what is asked now', () => {
    const key = requestKey('nas', here('main'));
    expect(visibleFound({ key, found: answer }, key, NO_FOUND)).toBe(answer);
  });
  it('drops it after a scope or query change', () => {
    const held = { key: requestKey('nas', here(null)), found: answer };
    expect(visibleFound(held, requestKey('nas', here('main')), NO_FOUND)).toBe(NO_FOUND);
    expect(visibleFound(held, requestKey('na', here(null)), NO_FOUND)).toBe(NO_FOUND);
    expect(visibleFound(held, null, NO_FOUND)).toBe(NO_FOUND);
  });
});
