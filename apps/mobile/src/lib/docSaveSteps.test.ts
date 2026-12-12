import { describe, expect, it, vi } from 'vitest';
import type { Base, TextDraft } from '@cache/core';
import { createDocSaver, type DocDraftStore, type DocSaveDeps } from './docSaveSteps';
import { docDraftIdsOf, draftKeysOf, newDocDraftKey, noteDraftIdsOf } from './draftKeys';

type Drafts = Map<string, TextDraft>;
const NEW = 'new:';

/** The new-doc drafts in the mocked store, as token → body. */
const newDrafts = (drafts: Drafts): Record<string, string> =>
  Object.fromEntries(
    [...drafts]
      .filter(([key]) => key.startsWith(NEW))
      .map(([key, d]) => [key.slice(NEW.length), d.body]),
  );

function setup(
  options: {
    id?: string | null;
    initialBody?: string;
    drafts?: Drafts;
    live?: Set<string>;
    createdId?: string;
  } = {},
) {
  const { id = null, initialBody = '# ', drafts = new Map(), live = new Set<string>() } = options;
  const createdId = options.createdId ?? 'doc-1';
  const writes: string[] = [];
  let release: (() => void) | undefined;
  let blocked = false;
  let failCreate = false;
  const store: DocDraftStore = {
    readDoc: (docId) => drafts.get(docId) ?? null,
    writeDoc: (docId, body, base) => void drafts.set(docId, { body, base }),
    clearDoc: (docId) => void drafts.delete(docId),
    newTokens: () => Object.keys(newDrafts(drafts)),
    readNew: (token) => drafts.get(NEW + token) ?? null,
    writeNew: (token, body) => void drafts.set(NEW + token, { body, base: null }),
    clearNew: (token) => void drafts.delete(NEW + token),
  };
  const wait = async () => {
    if (blocked)
      await new Promise<void>((resolve) => {
        release = resolve;
      });
  };
  const deps: DocSaveDeps = {
    drafts: store,
    live,
    create: vi.fn(async (body) => {
      writes.push(`create:${body}`);
      await wait();
      if (failCreate) throw new Error('offline');
      return createdId;
    }),
    update: vi.fn(async (docId, body) => {
      writes.push(`update:${docId}:${body}`);
      await wait();
    }),
    settle: (docId, body) => {
      if (drafts.get(docId)?.body === body) drafts.delete(docId);
    },
    created: vi.fn(),
    error: vi.fn(),
    idle: vi.fn(),
  };
  const saver = createDocSaver(id, initialBody, null, deps);
  return {
    saver,
    deps,
    drafts,
    live,
    writes,
    block: () => {
      blocked = true;
    },
    release: () => {
      blocked = false;
      release?.();
    },
    setFailCreate: (next: boolean) => {
      failCreate = next;
    },
  };
}

describe('doc save lifecycle', () => {
  it('a blank doc adopts the newest orphaned draft, creates it on open and clears only that key', async () => {
    const drafts: Drafts = new Map([
      [`${NEW}000000001-a`, { body: '# Older', base: null }],
      [`${NEW}000000002-b`, { body: '# Newest', base: null }],
    ]);
    const { saver, writes, deps, live } = setup({ drafts });
    expect(saver.start).toBe('# Newest');
    await saver.open();
    expect(writes).toEqual(['create:# Newest']);
    expect(deps.created).toHaveBeenCalledWith('doc-1');
    expect(newDrafts(drafts)).toEqual({ '000000001-a': '# Older' });
    expect(live.size).toBe(0);
    saver.dispose();
  });

  it('never adopts a draft a live saver owns: A’s late create clears only A’s key', async () => {
    const drafts: Drafts = new Map();
    const live = new Set<string>();
    const a = setup({ drafts, live, createdId: 'doc-a' });
    a.block();
    a.saver.change('# A');
    const creating = a.saver.flush();
    await Promise.resolve();

    const b = setup({ drafts, live, createdId: 'doc-b' });
    expect(b.saver.start).toBe('# ');
    b.saver.change('# B');
    expect(Object.values(newDrafts(drafts)).sort()).toEqual(['# A', '# B']);

    a.release();
    await creating;
    expect(Object.values(newDrafts(drafts))).toEqual(['# B']);
    a.saver.dispose();
    b.saver.dispose();
  });

  it('a capture-started doc keeps its text in its own key until created, and a failed create keeps it', async () => {
    const drafts: Drafts = new Map([[`${NEW}000000001-a`, { body: '# Leftover', base: null }]]);
    const cap = setup({ initialBody: '# Roadmap', drafts });
    expect(cap.saver.start).toBe('# Roadmap');
    cap.setFailCreate(true);
    await cap.saver.open();
    expect(cap.deps.error).toHaveBeenCalledTimes(1);
    expect(Object.values(newDrafts(drafts)).sort()).toEqual(['# Leftover', '# Roadmap']);
    cap.saver.change('# Roadmap\nMore');
    expect(Object.values(newDrafts(drafts)).sort()).toEqual(['# Leftover', '# Roadmap\nMore']);
    cap.saver.dispose();
    expect(cap.live.size).toBe(0);

    // once its screen is gone the failed draft is an orphan; the newest is adopted first
    const next = setup({ drafts });
    expect(next.saver.start).toBe('# Roadmap\nMore');
    next.saver.dispose();
  });

  it('a capture-started doc never adopts an orphan', async () => {
    const drafts: Drafts = new Map([[`${NEW}000000001-a`, { body: '# Leftover', base: null }]]);
    const { saver, writes } = setup({ initialBody: '# Roadmap', drafts });
    await saver.open();
    expect(writes).toEqual(['create:# Roadmap']);
    expect(newDrafts(drafts)).toEqual({ '000000001-a': '# Leftover' });
    saver.dispose();
  });

  it('clears its own key when the doc is emptied and skips creating it', async () => {
    const { saver, drafts, writes } = setup();
    saver.change('# Draft');
    expect(Object.values(newDrafts(drafts))).toEqual(['# Draft']);
    saver.change('# ');
    expect(newDrafts(drafts)).toEqual({});
    await saver.flush();
    expect(writes).toEqual([]);
    saver.dispose();
  });

  it('edits during an in-flight create land in the doc key and a follow-up update', async () => {
    const { saver, drafts, writes, block, release } = setup();
    block();
    saver.change('# First');
    const creating = saver.flush();
    await Promise.resolve();
    saver.change('# Later');
    expect(Object.values(newDrafts(drafts))).toEqual(['# Later']);
    release();
    await creating;
    expect(newDrafts(drafts)).toEqual({});
    expect(drafts.get('doc-1')?.body).toBe('# Later');

    await saver.flush();
    expect(writes).toEqual(['create:# First', 'update:doc-1:# Later']);
    expect(drafts.has('doc-1')).toBe(false);
    saver.dispose();
  });

  it('keeps its key on a failed create and clears it once a later create succeeds', async () => {
    const { saver, drafts, deps, setFailCreate } = setup();
    setFailCreate(true);
    saver.change('# Important');
    await saver.flush();
    expect(deps.error).toHaveBeenCalledTimes(1);
    expect(Object.values(newDrafts(drafts))).toEqual(['# Important']);

    setFailCreate(false);
    await saver.flush();
    expect(deps.created).toHaveBeenCalledWith('doc-1');
    expect(newDrafts(drafts)).toEqual({});
    expect(drafts.has('doc-1')).toBe(false);
    saver.dispose();
  });

  it('updates the created id and rebases only when stored matches and idle', async () => {
    const { saver, writes, deps } = setup();
    const base = { body: '# First', updatedAt: '2026-01-01' } as Base;
    saver.change('# First');
    saver.rebaseStored('# First', base);
    expect(saver.base()).toBeNull();
    await saver.flush();
    saver.rebaseStored('# Other', base);
    expect(saver.base()).toBeNull();
    saver.rebaseStored('# First', base);
    expect(saver.base()).toEqual(base);
    saver.change('# Next');
    await saver.flush();
    expect(writes).toEqual(['create:# First', 'update:doc-1:# Next']);
    expect(deps.update).toHaveBeenCalledWith('doc-1', '# Next', base);
    saver.dispose();
  });

  it('new-doc keys are drafts but never doc or note ids, so the stale sweep leaves them', () => {
    const keys = [newDocDraftKey('000000001-a')];
    expect(draftKeysOf(keys)).toEqual(keys);
    expect(docDraftIdsOf(keys)).toEqual([]);
    expect(noteDraftIdsOf(keys)).toEqual([]);
  });
});
