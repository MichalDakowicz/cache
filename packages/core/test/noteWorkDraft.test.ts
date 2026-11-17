import { describe, expect, it } from 'vitest';
import { encodeCapture, encodeDraft, parseCapture, parseDraft } from '../src/noteWork/draft';

const base = { updatedAt: '2026-11-17T10:00:00.000Z', body: 'old' };

describe('note drafts', () => {
  it('round-trips the text and its base', () => {
    expect(parseDraft(encodeDraft('new', base))).toEqual({ body: 'new', base });
  });

  it('keeps an unknown base as null', () => {
    expect(parseDraft(encodeDraft('new', null))).toEqual({ body: 'new', base: null });
  });

  it('refuses what this app did not write', () => {
    expect(parseDraft('plain text')).toBeNull();
    expect(parseDraft('{"v":1,"body":"x"}')).toBeNull();
    expect(parseDraft('{"v":2,"body":"x","base":{"updatedAt":1}}')).toBeNull();
    expect(parseDraft('null')).toBeNull();
  });
});

describe('capture drafts', () => {
  it('round-trips title, text and pin', () => {
    const draft = { title: 'T', body: 'b', pinned: true };
    expect(parseCapture(encodeCapture(draft))).toEqual(draft);
  });

  it('refuses a broken draft', () => {
    expect(parseCapture('{"v":2,"title":1}')).toBeNull();
    expect(parseCapture('nope')).toBeNull();
  });
});
