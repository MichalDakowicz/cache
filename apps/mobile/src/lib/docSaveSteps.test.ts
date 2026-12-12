import { describe, expect, it, vi } from 'vitest';
import type { Base, TextDraft } from '@cache/core';
import { createDocSaver, type DocDraftStore, type DocSaveDeps } from './docSaveSteps';
import { UNKNOWN_BASE } from './draftStart';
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
    /** Rows already stored (id → body), as if an earlier process created them. */
    rows?: Map<string, string>;
    claim?: boolean;
    /** Tokens the store fails to read. */
    unreadable?: string[];
  } = {},
) {
  const { id = null, initialBody = '# ', drafts = new Map(), live = new Set<string>() } = options;
  const rows = options.rows ?? new Map<string, string>();
  const writes: string[] = [];
  const bases: (Base | null)[] = [];
  let failDocWrite = false;
  let release: (() => void) | undefined;
  let blocked = false;
  let failCreate = false;
  const store: DocDraftStore = {
    readDoc: (docId) => drafts.get(docId) ?? null,
    writeDoc: (docId, body, base) => !failDocWrite && !!drafts.set(docId, { body, base }),
    clearDoc: (docId) => void drafts.delete(docId),
    newTokens: () => Object.keys(newDrafts(drafts)),
    readNew: (token) => {
      if (options.unreadable?.includes(token)) throw new Error('store');
      return drafts.get(NEW + token) ?? null;
    },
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
    create: vi.fn(async (body, rowId) => {
      writes.push(`create:${body}`);
      await wait();
      if (failCreate) throw new Error('offline');
      rows.set(rowId, body);
    }),
    stored: async (rowId) => rows.get(rowId) ?? null,
    update: vi.fn(async (docId, body, base) => {
      writes.push(`update:${docId}:${body}`);
      rows.set(docId, body);
      bases.push(base);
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
  if (options.claim !== false) saver.claim();
  return {
    saver,
    /** The id of the row created (or written into) first. */
    createdId: () => (deps.created as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as string,
    setFailDocWrite: (next: boolean) => {
      failDocWrite = next;
    },
    deps,
    drafts,
    live,
    writes,
    bases,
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
    expect(saver.start()).toBe('# Newest');
    await saver.open();
    expect(writes).toEqual(['create:# Newest']);
    expect(deps.created).toHaveBeenCalledWith('b');
    expect(newDrafts(drafts)).toEqual({ '000000001-a': '# Older' });
    expect(live.size).toBe(0);
    void saver.leave();
  });

  it('never adopts a draft a live saver owns: A’s late create clears only A’s key', async () => {
    const drafts: Drafts = new Map();
    const live = new Set<string>();
    const a = setup({ drafts, live });
    a.block();
    a.saver.change('# A');
    const creating = a.saver.flush();
    await Promise.resolve();

    const b = setup({ drafts, live });
    expect(b.saver.start()).toBe('# ');
    b.saver.change('# B');
    expect(Object.values(newDrafts(drafts)).sort()).toEqual(['# A', '# B']);

    a.release();
    await creating;
    expect(Object.values(newDrafts(drafts))).toEqual(['# B']);
    void a.saver.leave();
    void b.saver.leave();
  });

  it('a capture-started doc keeps its text in its own key until created, and a failed create keeps it', async () => {
    const drafts: Drafts = new Map([[`${NEW}000000001-a`, { body: '# Leftover', base: null }]]);
    const cap = setup({ initialBody: '# Roadmap', drafts });
    expect(cap.saver.start()).toBe('# Roadmap');
    cap.setFailCreate(true);
    await cap.saver.open();
    expect(cap.deps.error).toHaveBeenCalledTimes(1);
    expect(Object.values(newDrafts(drafts)).sort()).toEqual(['# Leftover', '# Roadmap']);
    cap.saver.change('# Roadmap\nMore');
    expect(Object.values(newDrafts(drafts)).sort()).toEqual(['# Leftover', '# Roadmap\nMore']);
    await cap.saver.leave();
    expect(cap.live.size).toBe(0);

    // once its screen is gone the failed draft is an orphan; the newest is adopted first
    const next = setup({ drafts });
    expect(next.saver.start()).toBe('# Roadmap\nMore');
    void next.saver.leave();
  });

  it('a capture-started doc never adopts an orphan', async () => {
    const drafts: Drafts = new Map([[`${NEW}000000001-a`, { body: '# Leftover', base: null }]]);
    const { saver, writes } = setup({ initialBody: '# Roadmap', drafts });
    await saver.open();
    expect(writes).toEqual(['create:# Roadmap']);
    expect(newDrafts(drafts)).toEqual({ '000000001-a': '# Leftover' });
    void saver.leave();
  });

  it('clears its own key when the doc is emptied and skips creating it', async () => {
    const { saver, drafts, writes } = setup();
    saver.change('# Draft');
    expect(Object.values(newDrafts(drafts))).toEqual(['# Draft']);
    saver.change('# ');
    expect(newDrafts(drafts)).toEqual({});
    await saver.flush();
    expect(writes).toEqual([]);
    void saver.leave();
  });

  it('edits during an in-flight create land in the doc key and a follow-up update', async () => {
    const { saver, drafts, writes, block, release, createdId } = setup();
    block();
    saver.change('# First');
    const creating = saver.flush();
    await Promise.resolve();
    saver.change('# Later');
    expect(Object.values(newDrafts(drafts))).toEqual(['# Later']);
    release();
    await creating;
    expect(newDrafts(drafts)).toEqual({});
    expect(drafts.get(createdId())?.body).toBe('# Later');

    await saver.flush();
    expect(writes).toEqual(['create:# First', `update:${createdId()}:# Later`]);
    expect(drafts.has(createdId())).toBe(false);
    void saver.leave();
  });

  it('keeps its key on a failed create and clears it once a later create succeeds', async () => {
    const { saver, drafts, deps, setFailCreate, createdId } = setup();
    setFailCreate(true);
    saver.change('# Important');
    await saver.flush();
    expect(deps.error).toHaveBeenCalledTimes(1);
    expect(Object.values(newDrafts(drafts))).toEqual(['# Important']);

    setFailCreate(false);
    await saver.flush();
    expect(deps.created).toHaveBeenCalledTimes(1);
    expect(newDrafts(drafts)).toEqual({});
    expect(drafts.has(createdId())).toBe(false);
    void saver.leave();
  });

  it('updates the created id and rebases only when stored matches and idle', async () => {
    const { saver, writes, deps, createdId } = setup();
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
    expect(writes).toEqual(['create:# First', `update:${createdId()}:# Next`]);
    expect(deps.update).toHaveBeenCalledWith(createdId(), '# Next', base);
    void saver.leave();
  });

  it('a render that is never mounted takes over nothing; the mounted one does', async () => {
    const drafts: Drafts = new Map([
      [`${NEW}000000003-c`, { body: '# ', base: null }],
      [`${NEW}000000002-b`, { body: '# Orphan', base: null }],
    ]);
    const live = new Set<string>();
    const dropped = setup({ drafts, live, claim: false });
    expect(dropped.saver.start()).toBe('# Orphan');
    expect(live.size).toBe(0);
    expect(Object.keys(newDrafts(drafts))).toHaveLength(2);

    const mounted = setup({ drafts, live });
    expect(mounted.saver.start()).toBe('# Orphan');
    expect([...live]).toEqual(['000000002-b']);
    expect(Object.keys(newDrafts(drafts))).toEqual(['000000002-b']);
    void mounted.saver.leave();
  });

  it('claimed again right after leaving (a replayed effect) it keeps its key and its drafts', async () => {
    const { saver, drafts, live, writes } = setup();
    const leaving = saver.leave();
    saver.claim();
    await leaving;
    expect(live.size).toBe(1);
    saver.change('# Kept');
    expect(Object.values(newDrafts(drafts))).toEqual(['# Kept']);
    await saver.flush();
    expect(writes).toEqual(['create:# Kept']);
    expect(live.size).toBe(0);
    void saver.leave();
  });

  it('an orphan whose row was already stored is written into that row on an unknown base', async () => {
    const drafts: Drafts = new Map([[`${NEW}000000001-row1`, { body: '# Typed', base: null }]]);
    const rows = new Map([['row1', '# Pulled from elsewhere']]);
    const { saver, writes, bases, deps } = setup({ drafts, rows });
    await saver.open();
    expect(writes).toEqual(['update:row1:# Typed']);
    // never judged against the local row, which may hold another device's newer edit
    expect(bases).toEqual([UNKNOWN_BASE]);
    expect(deps.created).toHaveBeenCalledWith('row1');
    expect(newDrafts(drafts)).toEqual({});
    saver.change('# Typed more');
    await saver.flush();
    expect(bases).toEqual([UNKNOWN_BASE, UNKNOWN_BASE]);
    void saver.leave();
  });

  it('an orphan whose row already holds its text writes nothing', async () => {
    const drafts: Drafts = new Map([[`${NEW}000000001-row1`, { body: '# Typed', base: null }]]);
    const { saver, writes, deps } = setup({ drafts, rows: new Map([['row1', '# Typed']]) });
    await saver.open();
    expect(writes).toEqual([]);
    expect(deps.created).toHaveBeenCalledWith('row1');
    void saver.leave();
  });

  it('a row its own failed create stored is updated on the known base', async () => {
    const rows = new Map<string, string>();
    const { saver, writes, bases, deps, setFailCreate } = setup({ rows });
    setFailCreate(true);
    saver.change('# One');
    await saver.flush();
    // the create got as far as storing the row before it failed
    const rowId = (deps.create as ReturnType<typeof vi.fn>).mock.calls[0]?.[1] as string;
    rows.set(rowId, '# One');
    setFailCreate(false);
    saver.change('# Two');
    await saver.flush();
    expect(writes).toEqual(['create:# One', `update:${rowId}:# Two`]);
    expect(bases).toEqual([null]);
    void saver.leave();
  });

  it('an orphan with no stored row is created as the row its token names', async () => {
    const drafts: Drafts = new Map([[`${NEW}000000001-row1`, { body: '# Typed', base: null }]]);
    const { saver, deps } = setup({ drafts });
    await saver.open();
    expect(deps.create).toHaveBeenCalledWith('# Typed', 'row1');
    void saver.leave();
  });

  it('keeps the new-doc key until the doc draft is stored', async () => {
    const { saver, drafts, live, setFailDocWrite, createdId } = setup();
    setFailDocWrite(true);
    saver.change('# Text');
    await saver.flush();
    expect(Object.values(newDrafts(drafts))).toEqual(['# Text']);
    expect(live.size).toBe(1);
    saver.change('# Text 1');
    // a restart would replay this key: it holds the latest text, never a stale one
    expect(Object.values(newDrafts(drafts))).toEqual(['# Text 1']);
    setFailDocWrite(false);
    saver.change('# Text 2');
    expect(newDrafts(drafts)).toEqual({});
    expect(drafts.get(createdId())?.body).toBe('# Text 2');
    expect(live.size).toBe(0);
    void saver.leave();
  });

  it('skips and keeps a new-doc draft the store cannot read, and drops an invalid one', () => {
    const drafts: Drafts = new Map([[`${NEW}000000002-b`, { body: '# Unreadable', base: null }]]);
    const store = setup({ drafts, unreadable: ['000000002-b'] });
    expect(store.saver.start()).toBe('# ');
    expect(newDrafts(drafts)).toEqual({ '000000002-b': '# Unreadable' });
    void store.saver.leave();

    // listed but parsed as nothing (not a draft this app wrote): dropped
    const listed = new Map(drafts);
    const invalid = setup({ drafts: listed, claim: false });
    invalid.deps.drafts.readNew = () => null;
    invalid.saver.claim();
    expect(newDrafts(listed)).toEqual({});
    void invalid.saver.leave();
  });

  it('new-doc keys are drafts but never doc or note ids, so the stale sweep leaves them', () => {
    const keys = [newDocDraftKey('000000001-a')];
    expect(draftKeysOf(keys)).toEqual(keys);
    expect(docDraftIdsOf(keys)).toEqual([]);
    expect(noteDraftIdsOf(keys)).toEqual([]);
  });
});
