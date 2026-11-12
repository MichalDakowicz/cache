import { describe, expect, it } from 'vitest';
import {
  contextLabel,
  contextOptions,
  ollamaLabel,
  searchHint,
  settlePending,
  showWebRow,
  withCurrent,
  withPending,
} from './aiText';

const index = (total: number, indexed: number) => ({ total, indexed, waiting: total - indexed });

describe('ollamaLabel', () => {
  it('names both states', () => {
    expect(ollamaLabel(true)).toBe('Running');
    expect(ollamaLabel(false)).toBe('Not reachable');
  });
});

describe('searchHint', () => {
  it('says up to date when nothing waits', () => {
    expect(searchHint(false, index(412, 412))).toBe('412 notes indexed · up to date');
    expect(searchHint(true, index(412, 412))).toBe('412 notes indexed · up to date');
  });

  it('counts only while this browser is indexing', () => {
    expect(searchHint(true, index(412, 120))).toBe('Indexing · 120 of 412');
    expect(searchHint(false, index(412, 120))).toBe('120 notes indexed · 292 waiting');
  });

  it('groups thousands and uses the singular', () => {
    expect(searchHint(true, index(2000, 1661))).toBe('Indexing · 1,661 of 2,000');
    expect(searchHint(false, index(1, 1))).toBe('1 note indexed · up to date');
    expect(searchHint(false, index(0, 0))).toBe('0 notes indexed · up to date');
  });
});

describe('contextOptions', () => {
  it('hides sizes above what the model holds', () => {
    expect(contextOptions(32, 40_960)).toEqual([8, 16, 32]);
    expect(contextOptions(32, 131_072)).toEqual([8, 16, 32, 128]);
  });

  it('offers all drawn sizes when the model is unknown', () => {
    expect(contextOptions(32, undefined)).toEqual([8, 16, 32, 128]);
  });

  it('treats a length of 0 as unknown', () => {
    expect(contextOptions(32, 0)).toEqual([8, 16, 32, 128]);
    expect(contextOptions(4, 0)).toEqual([4, 8, 16, 32, 128]);
  });

  it('keeps the set size even when it is not drawn or too large', () => {
    expect(contextOptions(4, 40_960)).toEqual([4, 8, 16, 32]);
    expect(contextOptions(128, 40_960)).toEqual([8, 16, 32, 128]);
  });

  it('labels in k', () => {
    expect(contextLabel(128)).toBe('128k');
  });
});

describe('withCurrent', () => {
  it('puts a stored name that is not listed first', () => {
    expect(withCurrent(['a', 'b'], 'b')).toEqual(['a', 'b']);
    expect(withCurrent([], 'gemma')).toEqual(['gemma']);
    expect(withCurrent(['a'], 'c')).toEqual(['c', 'a']);
  });
});

describe('pending changes', () => {
  const server = { chatModel: 'a', contextK: 32 as const, searchModel: 'e', web: false };

  it('lays what is still being saved over the server answer', () => {
    expect(withPending(server, { contextK: 8 })).toEqual({ ...server, contextK: 8 });
    expect(withPending(server, {})).toEqual(server);
  });

  it('keeps another field pending when one save settles', () => {
    const pending = { chatModel: 'b', contextK: 8 as const };
    expect(settlePending(pending, { chatModel: 'b' })).toEqual({ contextK: 8 });
  });

  it('keeps a newer change to the same field pending', () => {
    expect(settlePending({ contextK: 16 }, { contextK: 8 })).toEqual({ contextK: 16 });
    expect(settlePending({ contextK: 8 }, { contextK: 8 })).toEqual({});
  });

  it('a save result for one field does not undo a concurrent change of another', () => {
    const afterFirstSave = { ...server, chatModel: 'b' };
    const stillPending = settlePending({ chatModel: 'b', contextK: 8 }, { chatModel: 'b' });
    expect(withPending(afterFirstSave, stillPending)).toEqual({
      chatModel: 'b',
      contextK: 8,
      searchModel: 'e',
      web: false,
    });
  });

  it('keeps the web switch laid over the server answer until its save ends', () => {
    expect(withPending(server, { web: true }).web).toBe(true);
    expect(settlePending({ web: true }, { web: true })).toEqual({});
  });
});

describe('showWebRow', () => {
  const web = (address: string | null) => ({ enabled: false, address, reachable: false });
  it('shows while SearXNG is set up, or while the switch is on', () => {
    expect(showWebRow(web('http://s'), false)).toBe(true);
    expect(showWebRow(web(null), true)).toBe(true);
    expect(showWebRow(undefined, true)).toBe(true);
  });
  it('is hidden with no address and the switch off, or before the status is known', () => {
    expect(showWebRow(web(null), false)).toBe(false);
    expect(showWebRow(undefined, undefined)).toBe(false);
  });
});
