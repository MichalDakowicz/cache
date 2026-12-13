import { describe, expect, it } from 'vitest';
import { UNKNOWN_BASE } from './draftStart';
import { docDraftIdsOf, draftKeysOf, newDocDraftKey, noteDraftIdsOf } from './draftKeys';
import { type Drafts, NEW, newDrafts, setup } from './docSaveTestKit';

describe('doc new-draft lifecycle', () => {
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

  it('a handed-over capture draft is taken exactly, never a newer orphan, and created as its row', async () => {
    const drafts: Drafts = new Map([
      [`${NEW}000000001-mine`, { body: '# Roadmap\n  - first\nedited', base: null }],
      [`${NEW}000000009-other`, { body: '# Orphan', base: null }],
    ]);
    const cap = setup({ initialBody: '# Roadmap\n  - first', drafts, handoff: '000000001-mine' });
    // the stored draft wins over the route's first text
    expect(cap.saver.start()).toBe('# Roadmap\n  - first\nedited');
    expect(cap.live.has('000000001-mine')).toBe(true);
    await cap.saver.open();
    expect(cap.writes).toEqual(['create:# Roadmap\n  - first\nedited']);
    expect(cap.deps.created).toHaveBeenCalledWith('mine');
    expect(newDrafts(drafts)).toEqual({ '000000009-other': '# Orphan' });
    void cap.saver.leave();
  });

  it('a handed-over token whose draft is gone or unreadable opens with the route text', () => {
    const gone = setup({ initialBody: '# Typed', handoff: '000000001-x' });
    expect(gone.saver.start()).toBe('# Typed');
    void gone.saver.leave();
    const drafts: Drafts = new Map([[`${NEW}000000001-y`, { body: '# Kept', base: null }]]);
    const bad = setup({
      initialBody: '# Typed',
      drafts,
      handoff: '000000001-y',
      unreadable: ['000000001-y'],
    });
    expect(bad.saver.start()).toBe('# Typed');
    void bad.saver.leave();
    const blank: Drafts = new Map([[`${NEW}000000001-z`, { body: '# ', base: null }]]);
    const empty = setup({ initialBody: '# Typed', drafts: blank, handoff: '000000001-z' });
    expect(empty.saver.start()).toBe('# Typed');
    void empty.saver.leave();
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
