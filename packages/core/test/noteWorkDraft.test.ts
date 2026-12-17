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

  it('keeps the id of the note being saved, and reads an older draft without one', () => {
    const draft = { title: 'T', body: 'b', pinned: false, noteId: 'n-1' };
    expect(parseCapture(encodeCapture(draft))).toEqual(draft);
    expect(parseCapture('{"v":2,"title":"T","body":"b","pinned":false}')).toEqual({
      title: 'T',
      body: 'b',
      pinned: false,
    });
    expect(parseCapture('{"v":2,"title":"T","body":"b","noteId":4}')).not.toHaveProperty('noteId');
  });

  it('keeps the token of the doc the text was handed to', () => {
    const draft = { title: 'T', body: 'b', pinned: false, docToken: 'x-1' };
    expect(parseCapture(encodeCapture(draft))).toEqual(draft);
    expect(parseCapture('{"v":2,"title":"T","body":"b","docToken":4}')).not.toHaveProperty(
      'docToken',
    );
  });

  it('refuses a broken draft', () => {
    expect(parseCapture('{"v":2,"title":1}')).toBeNull();
    expect(parseCapture('nope')).toBeNull();
  });
});
