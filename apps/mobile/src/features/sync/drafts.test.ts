import { describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => new Map<string, string>());
vi.mock('../../native/storage', () => ({
  keyValue: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  },
  storedKeys: () => [...store.keys()],
}));
import {
  clearAllDrafts,
  clearNewDocDraft,
  readNewDocDraft,
  writeDocDraft,
  writeNewDocDraft,
} from './drafts';

describe('new doc draft', () => {
  it('restores text from storage and can migrate it to the doc key', () => {
    clearAllDrafts();
    writeNewDocDraft('t1', '# typed');
    expect(readNewDocDraft('t1')?.body).toBe('# typed');
    writeDocDraft('one', readNewDocDraft('t1')!.body, null);
    clearNewDocDraft('t1');
    expect(readNewDocDraft('t1')).toBeNull();
    expect([...store.keys()]).toEqual(['cache-draft:doc:one']);
    clearAllDrafts();
    expect(store.size).toBe(0);
  });
});
