import { describe, expect, it } from 'vitest';
import { parseRequest, pendingOf, searchPlan } from '../../../supabase/functions/ai/lib';

describe('search and warm requests', () => {
  it('clamps a long query to 500 characters instead of refusing it', () => {
    const r = parseRequest({ op: 'search', q: 'x'.repeat(900), tsq: 'x' });
    expect(r && r.op === 'search' && r.q.length).toBe(500);
  });

  it('still refuses a tsquery that is too long, which the client treats as a fallback', () => {
    expect(parseRequest({ op: 'search', q: 'x', tsq: 'y'.repeat(1001) })).toBeNull();
  });

  it('accepts warm with nothing else', () => {
    expect(parseRequest({ op: 'warm' })).toEqual({ op: 'warm' });
  });

  it('plans words only for an empty query and nothing at all when both are empty', () => {
    expect(searchPlan('  ', 'fake:*')).toEqual({ meaning: false, empty: false });
    expect(searchPlan('', '')).toEqual({ meaning: false, empty: true });
    expect(searchPlan('fake', '')).toEqual({ meaning: true, empty: false });
  });
});

describe('pendingOf', () => {
  it('reads the retriable count and defaults to zero', () => {
    expect(pendingOf([{ total: 5, indexed: 2, pending: 2 }])).toBe(2);
    expect(pendingOf([])).toBe(0);
    expect(pendingOf([{ total: 5, indexed: 2 }])).toBe(0);
  });
});
