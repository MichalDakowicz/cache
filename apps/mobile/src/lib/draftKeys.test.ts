import { describe, expect, it } from 'vitest';
import {
  CAPTURE_DRAFT_KEY,
  draftKeysOf,
  isStaleNoteDraft,
  noteDraftIdsOf,
  noteDraftKey,
} from './draftKeys';

const keys = [
  'cache-session',
  noteDraftKey('a'),
  noteDraftKey('b'),
  CAPTURE_DRAFT_KEY,
  'cache-drafty',
  'cache-server',
];

describe('draft keys', () => {
  it('finds every draft, the capture one included, and nothing else', () => {
    expect(draftKeysOf(keys)).toEqual([noteDraftKey('a'), noteDraftKey('b'), CAPTURE_DRAFT_KEY]);
  });

  it('finds the ids of the note drafts only', () => {
    expect(noteDraftIdsOf(keys)).toEqual(['a', 'b']);
  });
});

describe('isStaleNoteDraft', () => {
  it('is stale when the row already holds the text', () => {
    expect(isStaleNoteDraft('x', { body: 'x' }, false)).toBe(true);
  });

  it('is kept when the row holds other text', () => {
    expect(isStaleNoteDraft('x', { body: 'y' }, true)).toBe(false);
  });

  it('is stale for a missing row only when the copy is durable', () => {
    expect(isStaleNoteDraft('x', null, true)).toBe(true);
    expect(isStaleNoteDraft('x', null, false)).toBe(false);
  });
});
