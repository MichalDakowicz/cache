import { describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => new Map<string, string>());
const refuse = vi.hoisted(() => ({ newDoc: false }));
vi.mock('../../native/storage', () => ({
  keyValue: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (refuse.newDoc && key.includes('new-doc:')) throw new Error('full');
      store.set(key, value);
    },
    removeItem: (key: string) => store.delete(key),
  },
  storedKeys: () => [...store.keys()],
}));
import { handCaptureToDoc } from './captureHandoff';
import {
  newDocDraftTokens,
  noteDraftIds,
  readCaptureDraft,
  readNewDocDraft,
  writeCaptureDraft,
} from '../sync/drafts';

const typed = { title: 'Roadmap', body: '  - first\nlast  ', pinned: false };

describe('capture → doc handoff', () => {
  it('stores the doc draft, then drops the capture draft; a restart reads it back', () => {
    store.clear();
    writeCaptureDraft(typed);
    const handed = handCaptureToDoc(typed.title, typed.body);
    if (!handed) throw new Error('expected a handoff');
    expect(handed.body).toBe('# Roadmap\n  - first\nlast  ');
    // a restart only has what is in the store
    expect(readCaptureDraft()).toBeNull();
    expect(newDocDraftTokens()).toEqual([handed.token]);
    expect(readNewDocDraft(handed.token)?.body).toBe(handed.body);
    expect(noteDraftIds()).toEqual([]);
    expect([...store.keys()].some((key) => key.includes('note'))).toBe(false);
  });

  it('keeps the capture draft when the doc draft cannot be stored', () => {
    store.clear();
    writeCaptureDraft(typed);
    refuse.newDoc = true;
    expect(handCaptureToDoc(typed.title, typed.body)).toBeNull();
    refuse.newDoc = false;
    expect(readCaptureDraft()).toMatchObject({ title: 'Roadmap', body: typed.body });
    expect(newDocDraftTokens()).toEqual([]);
  });

  it('an empty bar stores nothing and still opens a blank doc', () => {
    store.clear();
    expect(handCaptureToDoc('', ' ')?.body).toBe('# ');
    expect([...store.keys()]).toEqual([]);
  });
});
