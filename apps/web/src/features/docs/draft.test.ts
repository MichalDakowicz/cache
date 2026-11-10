import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAllDrafts, readDraft, writeDraft } from './draft';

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
    writeDraft('note', 'n1', 'a');
    writeDraft('doc', 'd1', 'b');
    store.set('cache-device-id', 'keep');
    clearAllDrafts();
    expect(readDraft('note', 'n1')).toBeNull();
    expect(readDraft('doc', 'd1')).toBeNull();
    expect([...store.keys()]).toEqual(['cache-device-id']);
  });
});
