import { describe, expect, it } from 'vitest';
import {
  CAPTURE_DRAFT_KEY,
  docDraftIdsOf,
  docDraftKey,
  draftKeysOf,
  isStaleNoteDraft,
  noteDraftIdsOf,
  noteDraftKey,
} from './draftKeys';

const keys = [
  'cache-session',
  noteDraftKey('a'),
  noteDraftKey('b'),
  docDraftKey('d1'),
  CAPTURE_DRAFT_KEY,
  'cache-drafty',
  'cache-server',
];

describe('draft keys', () => {
  it('finds every draft, docs and capture included, and nothing else', () => {
    expect(draftKeysOf(keys)).toEqual([
      noteDraftKey('a'),
      noteDraftKey('b'),
      docDraftKey('d1'),
      CAPTURE_DRAFT_KEY,
    ]);
  });

  it('finds the ids of the note drafts only', () => {
    expect(noteDraftIdsOf(keys)).toEqual(['a', 'b']);
  });

  it('finds the ids of the doc drafts only', () => {
    expect(docDraftIdsOf(keys)).toEqual(['d1']);
  });
});

describe('isStaleNoteDraft', () => {
  const base = { updatedAt: 't', body: 'x' };
  const ready = { durable: true, pulled: true };

  it('is stale when the row already holds the text', () => {
    expect(
      isStaleNoteDraft({ body: 'x', base: null }, { body: 'x' }, { durable: false, pulled: false }),
    ).toBe(true);
  });

  it('is kept when the row holds other text', () => {
    expect(isStaleNoteDraft({ body: 'x', base }, { body: 'y' }, ready)).toBe(false);
  });

  it('is stale for a missing row only when durable and the copy has pulled', () => {
    expect(isStaleNoteDraft({ body: 'x', base }, null, ready)).toBe(true);
    expect(isStaleNoteDraft({ body: 'x', base }, null, { durable: false, pulled: true })).toBe(
      false,
    );
    expect(isStaleNoteDraft({ body: 'x', base }, null, { durable: true, pulled: false })).toBe(
      false,
    );
  });

  it('keeps a draft with no base even when the row is missing', () => {
    expect(isStaleNoteDraft({ body: 'x', base: null }, null, ready)).toBe(false);
  });
});
