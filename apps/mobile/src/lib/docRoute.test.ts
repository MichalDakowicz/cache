import { describe, expect, it } from 'vitest';
import { opensWriting, routeOf } from './docRoute';
import { type Drafts, NEW, newDrafts, setup } from './docSaveTestKit';

describe('routeOf', () => {
  it('keeps the new route key once the doc has an id', () => {
    const fresh = routeOf({ kind: 'new', key: 3, initialBody: '# ', from: null }, null);
    expect(fresh).toMatchObject({ routeKey: 3, id: null });
    const saved = routeOf({ kind: 'existing', id: 'abc', from: null }, { key: 3, id: 'abc' });
    expect(saved).toMatchObject({ routeKey: 3, id: 'abc', bound: true });
  });
  it('only a brand-new doc opens writing, never the same doc opened again once saved', () => {
    expect(opensWriting(routeOf({ kind: 'new', key: 3, initialBody: '', from: null }, null))).toBe(
      true,
    );
    const again = routeOf({ kind: 'existing', id: 'abc', from: null }, { key: 3, id: 'abc' });
    expect(again.routeKey).toBe(3);
    expect(opensWriting(again)).toBe(false);
    expect(opensWriting(routeOf({ kind: 'existing', id: 'xyz', from: null }, null))).toBe(false);
  });
  it('another doc is its own route', () => {
    expect(
      routeOf({ kind: 'existing', id: 'xyz', from: null }, { key: 3, id: 'abc' }),
    ).toMatchObject({
      routeKey: 'xyz',
      bound: false,
    });
  });
  it('a capture-started route hands its draft over: one row, the draft retired, never adopted again', async () => {
    const drafts: Drafts = new Map([[`${NEW}000000001-cap`, { body: '# Plan', base: null }]]);
    const route = routeOf(
      { kind: 'new', key: 4, initialBody: '# Plan', from: null, token: '000000001-cap' },
      null,
    );
    expect(route.handoff).toBe('000000001-cap');
    const cap = setup({ initialBody: route.initialBody, drafts, handoff: route.handoff });
    await cap.saver.open();
    expect(cap.writes).toEqual(['create:# Plan']);
    expect(newDrafts(drafts)).toEqual({});
    void cap.saver.leave();

    const later = routeOf({ kind: 'new', key: 5, initialBody: '# ', from: null }, null);
    expect(later.handoff).toBeUndefined();
    const blank = setup({ initialBody: later.initialBody, drafts, handoff: later.handoff });
    expect(blank.saver.start()).toBe('# ');
    await blank.saver.open();
    expect(blank.writes).toEqual([]);
    void blank.saver.leave();
  });
});
