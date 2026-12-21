import { beforeEach, describe, expect, it, vi } from 'vitest';

const lock = { open: true, enter: new Set<() => void>() };
vi.mock('../lock/lockStore', () => ({
  isOpen: () => lock.open,
  onEnterOpen: (fn: () => void) => {
    lock.enter.add(fn);
    return () => lock.enter.delete(fn);
  },
}));
vi.mock('../sync/syncInstance', () => ({ sessionGuard: () => () => true }));
vi.mock('../../native/cacheDir', () => ({ deleteCacheFile: vi.fn() }));
vi.mock('./saveToast', () => ({ failKind: () => 'local', toastSaveFailure: vi.fn() }));
const edits: { id: string; body: string }[] = [];
vi.mock('./editBody', () => ({
  editBody: async (id: string, change: (b: string) => string) =>
    void edits.push({ id, body: change('Saved text\nsecond') }),
}));
// storing is the slow part: here each picture is stored at once, as `stored` says
const stored = { ids: ['11111111-1111-4111-8111-111111111111'] };
vi.mock('../images/addPicked', () => ({
  addPicked: (_p: unknown, _parent: unknown, done: (ids: string[]) => void) => done(stored.ids),
}));
const kept = new Map<string, string>();
vi.mock('../../native/storage', () => ({
  keyValue: {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  },
}));

const { commitLines, routeRecovered, setPickTarget } = await import('./pickTarget');
const { rememberPick, keptPick } = await import('../images/pickDestination');

const LINE = '![](cache-image:11111111-1111-4111-8111-111111111111)';
const pic = { uri: 'file:///p', mimeType: 'image/jpeg', size: 1, name: null };
const target = () => ({ insert: vi.fn(), spotAt: vi.fn(() => ({ id: 7, offset: 2 })) });

beforeEach(() => {
  lock.open = true;
  lock.enter.clear();
  edits.length = 0;
});

describe('lines of stored pictures', () => {
  it('wait for the unlock when Cache locked while the pictures were stored', () => {
    const t = target();
    const stop = setPickTarget('n1', t);
    lock.open = false;
    commitLines('n1', [LINE], { id: 3, offset: 0 });
    expect(t.insert).not.toHaveBeenCalled();
    lock.open = true;
    lock.enter.forEach((fn) => fn());
    expect(t.insert).toHaveBeenCalledWith([LINE], { id: 3, offset: 0 });
    stop();
  });

  it('go at the end of the saved text when the note was closed meanwhile', () => {
    lock.open = false;
    const stop = setPickTarget('n1', target());
    commitLines('n1', [LINE], null);
    stop();
    lock.open = true;
    lock.enter.forEach((fn) => fn());
    expect(edits).toEqual([{ id: 'n1', body: `Saved text\nsecond\n${LINE}` }]);
  });
});

const bar = (id: string, saved: boolean) => ({
  id: () => id,
  saved: vi.fn(async () => saved),
  stage: vi.fn(),
});

describe('a pick that came back after Android killed the app', () => {
  it('goes to the note it was picked for, at its caret, not the note open now', async () => {
    rememberPick({ kind: 'note', id: 'n1', at: { row: 2, offset: 5 } });
    const n1 = target();
    const other = target();
    const stops = [setPickTarget('n1', n1), setPickTarget('n2', other)];
    const b = bar('cap-now', false);
    await routeRecovered([pic], keptPick(), b);
    expect(b.stage).not.toHaveBeenCalled();
    expect(other.insert).not.toHaveBeenCalled();
    expect(n1.spotAt).toHaveBeenCalledWith({ row: 2, offset: 5 });
    expect(n1.insert).toHaveBeenCalledWith([LINE], { id: 7, offset: 2 });
    stops.forEach((s) => s());
  });

  it('goes to a note that is closed now at the end of its text', async () => {
    rememberPick({ kind: 'note', id: 'n3', at: null });
    await routeRecovered([pic], keptPick(), bar('cap-now', false));
    expect(edits).toEqual([{ id: 'n3', body: `Saved text\nsecond\n${LINE}` }]);
  });

  it('goes after its caret row while the relaunched note has no editor yet', async () => {
    await routeRecovered(
      [pic],
      { kind: 'note', id: 'n4', at: { row: 0, offset: 0 } },
      bar('c', false),
    );
    const { body } = edits[0]!;
    expect(body.indexOf(LINE)).toBeLessThan(body.indexOf('second'));
  });

  it('goes into the bar at its caret while the bar holds the capture it was picked for', async () => {
    rememberPick({ kind: 'capture', id: 'cap-1', at: { row: 1, offset: 0 } });
    const b = bar('cap-1', false);
    await routeRecovered([pic], keptPick(), b);
    expect(b.stage).toHaveBeenCalledWith([pic], { row: 1, offset: 0 });
    expect(b.saved).not.toHaveBeenCalled();
    expect(edits).toEqual([]);
  });

  it('follows the note its capture became once that capture was saved', async () => {
    rememberPick({ kind: 'capture', id: 'cap-1', at: { row: 0, offset: 0 } });
    const b = bar('cap-2', true);
    await routeRecovered([pic], keptPick(), b);
    expect(b.saved).toHaveBeenCalledWith('cap-1');
    expect(b.stage).not.toHaveBeenCalled();
    expect(edits).toEqual([{ id: 'cap-1', body: `Saved text\nsecond\n${LINE}` }]);
  });

  it('is not lost when the camera was opened from a blank bar: that capture was never kept', async () => {
    rememberPick({ kind: 'capture', id: 'cap-blank', at: { row: 0, offset: 0 } });
    // the restart chose a fresh id and no note has the old one
    const b = bar('cap-fresh', false);
    await routeRecovered([pic], keptPick(), b);
    expect(b.stage).toHaveBeenCalledWith([pic], null);
    expect(edits).toEqual([]);
  });
});

describe('a doc pick that came back after a kill', () => {
  it('goes after the caret line of the doc it was picked for', async () => {
    await routeRecovered(
      [pic],
      { kind: 'doc', id: 'd1', at: { row: 0, offset: 0 } },
      bar('c', false),
    );
    expect(edits).toEqual([{ id: 'd1', body: `Saved text\n${LINE}\nsecond` }]);
  });
});
