import { describe, expect, it } from 'vitest';
import { UNKNOWN_BASE, draftStart } from './draftStart';

const stored = { body: 'stored', base: { updatedAt: 't2', body: 'stored' } };

describe('draftStart', () => {
  it('starts from the stored note when there is no draft or it is the same text', () => {
    expect(draftStart(null, stored)).toEqual({ kind: 'stored' });
    expect(draftStart({ body: 'stored', base: null }, stored)).toEqual({ kind: 'stored' });
  });

  it('puts back a draft typed on the version that is stored now', () => {
    const base = { updatedAt: 't2', body: 'old' };
    expect(draftStart({ body: 'typed', base }, stored)).toEqual({
      kind: 'restore',
      body: 'typed',
      base,
      matches: true,
    });
  });

  it('keeps the older base of a draft when the note moved on, so the engine merges or parks it', () => {
    const base = { updatedAt: 't1', body: 'old' };
    expect(draftStart({ body: 'typed', base }, stored)).toMatchObject({ base, matches: false });
  });

  it('never gives a draft of unknown version the stored one: it would overwrite silently', () => {
    expect(draftStart({ body: 'typed', base: null }, stored)).toEqual({
      kind: 'restore',
      body: 'typed',
      base: UNKNOWN_BASE,
      matches: false,
    });
    expect(draftStart({ body: 'typed', base: null }, { body: 's', base: null })).toMatchObject({
      matches: false,
    });
  });
});
