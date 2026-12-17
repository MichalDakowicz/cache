import { describe, expect, it } from 'vitest';
import { UNKNOWN_BASE } from './draftStart';
import { type Drafts, NEW, newDrafts, setup } from './docSaveTestKit';

describe('doc save: restarts, replays and shared tokens', () => {
  it('a copy in memory keeps the new-doc key, with the latest text, until the row is safe', async () => {
    const drafts: Drafts = new Map();
    const live = new Set<string>();
    const safe: (() => void)[] = [];
    const a = setup({ drafts, live, retire: (_id, done) => void safe.push(done) });
    a.saver.change('# One');
    await a.saver.flush();
    const row = a.createdId();
    a.saver.change('# Two');
    await a.saver.flush();
    expect(Object.values(newDrafts(drafts))).toEqual(['# Two']);
    await a.saver.leave();
    // still claimed: no other screen of this run takes it while its row is only in memory
    expect(live.size).toBe(1);

    // the app dies before the push: the copy (and its row) is gone, the key is not
    const restart = setup({ drafts });
    expect(restart.saver.start()).toBe('# Two');
    await restart.saver.open();
    expect(restart.deps.create).toHaveBeenCalledWith('# Two', row);
    void restart.saver.leave();
  });

  it('drops the kept key once its row has reached the server', async () => {
    const safe: (() => void)[] = [];
    const { saver, drafts, live } = setup({ retire: (_id, done) => void safe.push(done) });
    saver.change('# One');
    await saver.flush();
    expect(Object.keys(newDrafts(drafts))).toHaveLength(1);
    safe.forEach((done) => done());
    expect(newDrafts(drafts)).toEqual({});
    expect(live.size).toBe(0);
    void saver.leave();
  });

  it('a replayed handoff without its draft binds to the stored row and sends nothing', async () => {
    const rows = new Map([['row1', '# Newer']]);
    const { saver, writes, drafts, deps, bases } = setup({
      initialBody: '# First',
      handoff: '000000001-row1',
      rows,
    });
    await saver.open();
    expect(writes).toEqual([]);
    expect(deps.created).toHaveBeenCalledWith('row1');
    expect(rows.get('row1')).toBe('# Newer');
    expect(drafts.has('row1')).toBe(false);
    // typing over the stale text is judged against an unknown base, never saved blindly
    saver.change('# First, typed');
    await saver.flush();
    expect(bases).toEqual([UNKNOWN_BASE]);
    void saver.leave();
  });

  it('a replayed handoff whose kept draft differs from its row is parked, not overwritten', async () => {
    const drafts: Drafts = new Map([[`${NEW}000000001-row1`, { body: '# Kept', base: null }]]);
    const rows = new Map([['row1', '# Newer']]);
    const { saver, writes, bases } = setup({
      initialBody: '# First',
      drafts,
      handoff: '000000001-row1',
      rows,
    });
    await saver.open();
    expect(writes).toEqual(['update:row1:# Kept']);
    expect(bases).toEqual([UNKNOWN_BASE]);
    void saver.leave();
  });

  it('one owner per handed-over token: a second screen neither creates nor releases it', async () => {
    const token = '000000001-row1';
    const drafts: Drafts = new Map([[`${NEW}${token}`, { body: '# Handed', base: null }]]);
    const live = new Set<string>();
    const rows = new Map<string, string>();
    const a = setup({ initialBody: '# Handed', drafts, live, rows, handoff: token });
    a.block();
    const opening = a.saver.open();
    const b = setup({ initialBody: '# Handed', drafts, live, rows, handoff: token });
    await b.saver.open();
    await b.saver.leave();
    expect(b.writes).toEqual([]);
    expect(live.has(token)).toBe(true);

    a.release();
    await opening;
    expect(a.writes).toEqual(['create:# Handed']);
    expect(rows.size).toBe(1);
    void a.saver.leave();
  });
});
