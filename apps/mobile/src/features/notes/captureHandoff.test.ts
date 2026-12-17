import { describe, expect, it, vi } from 'vitest';
import type { CaptureDraft } from '@cache/core';

const store = vi.hoisted(() => new Map<string, string>());
const refuse = vi.hoisted(() => ({ newDoc: false, clearCapture: false }));
vi.mock('../../native/storage', () => ({
  keyValue: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (refuse.newDoc && key.includes('new-doc:')) throw new Error('full');
      store.set(key, value);
    },
    // a kill right before the capture draft is cleared leaves it in place
    removeItem: (key: string) =>
      (refuse.clearCapture && key.endsWith('capture')) || store.delete(key),
  },
  storedKeys: () => [...store.keys()],
}));
import { handCaptureToDoc } from './captureHandoff';
import { createDocSaver } from '../../lib/docSaveSteps';
import { docIdOfToken } from '../../lib/draftKeys';
import {
  clearDocDraft,
  clearNewDocDraft,
  newDocDraftTokens,
  noteDraftIds,
  readCaptureDraft,
  readDocDraft,
  readNewDocDraft,
  writeCaptureDraft,
  writeDocDraft,
  writeNewDocDraft,
} from '../sync/drafts';

const typed = { title: 'Roadmap', body: '  - first\nlast  ', pinned: false };

/** Opens the doc "Start a doc" opens (as the doc screen would) and lets it save; returns the rows. */
async function openStarted(
  handed: { token?: string; body: string },
  rows = new Map<string, string>(),
) {
  const saver = createDocSaver(
    null,
    handed.body,
    null,
    {
      drafts: {
        readDoc: readDocDraft,
        writeDoc: writeDocDraft,
        clearDoc: clearDocDraft,
        newTokens: newDocDraftTokens,
        readNew: readNewDocDraft,
        writeNew: writeNewDocDraft,
        clearNew: clearNewDocDraft,
      },
      live: new Set(),
      create: async (body, id) => void rows.set(id, body),
      stored: async (id) => rows.get(id) ?? null,
      update: async (id, body) => void rows.set(id, body),
      settle: (id) => clearDocDraft(id),
      created: () => undefined,
      error: () => undefined,
      idle: () => undefined,
      retire: (_id, done) => done(),
    },
    handed.token ?? null,
  );
  saver.claim();
  await saver.open();
  await saver.leave();
  return rows;
}

/** What the bar does after a restart: it reopens with the stored draft, then "Start a doc". */
const retry = (): ReturnType<typeof handCaptureToDoc> =>
  handCaptureToDoc(readCaptureDraft() ?? { title: '', body: '', pinned: false });

describe('capture → doc handoff', () => {
  it('stores the doc draft, then drops the capture draft; a restart reads it back', () => {
    store.clear();
    writeCaptureDraft(typed);
    const handed = handCaptureToDoc(typed);
    if (!handed?.token) throw new Error('expected a handoff');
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
    expect(handCaptureToDoc(typed)).toBeNull();
    refuse.newDoc = false;
    expect(readCaptureDraft()).toMatchObject({ title: 'Roadmap', body: typed.body });
    expect(newDocDraftTokens()).toEqual([]);
  });

  it('an empty bar stores nothing and opens a blank doc with no token', () => {
    store.clear();
    expect(handCaptureToDoc({ title: '', body: ' ', pinned: false })).toEqual({ body: '# ' });
    expect([...store.keys()]).toEqual([]);
  });

  it('a kill after the clear: the empty bar’s blank doc takes the text, as one doc', async () => {
    store.clear();
    writeCaptureDraft(typed);
    const handed = handCaptureToDoc(typed);
    // killed before the doc screen saved anything; after the restart the bar is empty
    expect(readCaptureDraft()).toBeNull();
    const again = retry();
    expect(again?.token).toBeUndefined();
    const rows = await openStarted(again!);
    expect([...rows]).toEqual([[docIdOfToken(handed!.token!), '# Roadmap\n  - first\nlast  ']]);
    expect(newDocDraftTokens()).toEqual([]);
  });

  it('a kill before the clear: the retry takes the same doc, edits included, as one doc', async () => {
    store.clear();
    writeCaptureDraft(typed);
    refuse.clearCapture = true;
    const first = handCaptureToDoc(typed);
    refuse.clearCapture = false;
    // the restart finds both drafts; the bar holds the text and the doc it was handed to
    const kept = readCaptureDraft() as CaptureDraft;
    expect(kept).toMatchObject({ ...typed, docToken: first!.token });
    const again = handCaptureToDoc({ ...kept, body: `${kept.body}\nmore` });
    expect(again?.token).toBe(first!.token);
    expect(readCaptureDraft()).toBeNull();
    expect(newDocDraftTokens()).toEqual([first!.token]);
    const rows = await openStarted(again!);
    expect([...rows]).toEqual([
      [docIdOfToken(first!.token!), '# Roadmap\n  - first\nlast  \nmore'],
    ]);
    expect(newDocDraftTokens()).toEqual([]);
    // nothing is left over for a later blank doc to take a second time
    expect((await openStarted(retry()!)).size).toBe(0);
  });

  it('text made only of # is the owner’s text: handed over and created', async () => {
    store.clear();
    const bar = { title: '', body: '#######', pinned: false };
    writeCaptureDraft(bar);
    const handed = handCaptureToDoc(bar);
    expect(handed?.body).toBe('# \n#######');
    expect(newDocDraftTokens()).toEqual([handed!.token]);
    const rows = await openStarted(handed!);
    expect([...rows.values()]).toEqual(['# \n#######']);
  });
});
