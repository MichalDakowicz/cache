import { describe, expect, it } from 'vitest';
import { decodeCapture, decodeDraft, encodeCapture, encodeDraft } from './draft';

const base = { updatedAt: '2026-11-17T10:00:00.000Z', body: 'old' };

describe('note drafts', () => {
  it('round-trips the text and its base', () => {
    expect(decodeDraft(encodeDraft('new', base))).toEqual({ body: 'new', base });
  });

  it('keeps an unknown base as null', () => {
    expect(decodeDraft(encodeDraft('new', null))).toEqual({ body: 'new', base: null });
  });

  it('refuses what this app did not write', () => {
    expect(decodeDraft('plain text')).toBeNull();
    expect(decodeDraft('{"v":1,"body":"x"}')).toBeNull();
    expect(decodeDraft('{"v":2,"body":"x","base":{"updatedAt":1}}')).toBeNull();
    expect(decodeDraft('null')).toBeNull();
  });
});

describe('capture drafts', () => {
  it('round-trips title, text and pin', () => {
    const draft = { title: 'T', body: 'b', pinned: true };
    expect(decodeCapture(encodeCapture(draft))).toEqual(draft);
  });

  it('refuses a broken draft', () => {
    expect(decodeCapture('{"v":2,"title":1}')).toBeNull();
    expect(decodeCapture('nope')).toBeNull();
  });
});
