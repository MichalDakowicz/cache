import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAllDrafts, decodeDraft, readDraft, writeDraft } from './draft';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    key: (i: number) => [...store.keys()][i] ?? null,
    get length() {
      return store.size;
    },
  });
});

describe('clearAllDrafts', () => {
  it('removes every note and doc draft and nothing else', () => {
    writeDraft('note', 'n1', 'a', null);
    writeDraft('doc', 'd1', 'b', null);
    store.set('cache-device-id', 'keep');
    clearAllDrafts();
    expect(readDraft('note', 'n1')?.body ?? null).toBeNull();
    expect(readDraft('doc', 'd1')?.body ?? null).toBeNull();
    expect([...store.keys()]).toEqual(['cache-device-id']);
  });
});

describe('draft base', () => {
  const base = { updatedAt: '2026-11-11T10:00:00Z', body: 'old' };

  it('stores the base with the text and reads it back', () => {
    writeDraft('note', 'n1', 'typed', base);
    expect(readDraft('note', 'n1')).toEqual({ body: 'typed', base });
  });

  it('reads an old plain-text draft as text with no base', () => {
    store.set('cache-draft:doc:d1', 'plain text');
    expect(readDraft('doc', 'd1')).toEqual({ body: 'plain text', base: null });
  });

  it('keeps text that looks like JSON intact', () => {
    expect(decodeDraft('{"a":1}')).toEqual({ body: '{"a":1}', base: null });
    writeDraft('note', 'n1', '{"v":2,"body":"x","base":null}', null);
    expect(readDraft('note', 'n1')?.body).toBe('{"v":2,"body":"x","base":null}');
  });

  it('treats a malformed base as a plain text draft', () => {
    const raw = JSON.stringify({ v: 2, body: 'x', base: { updatedAt: 1 } });
    expect(decodeDraft(raw)).toEqual({ body: raw, base: null });
  });
});
