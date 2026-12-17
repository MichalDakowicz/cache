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
vi.mock('./saveToast', () => ({ failKind: () => 'local', toastSaveFailure: vi.fn() }));
const edits: { id: string; body: string }[] = [];
vi.mock('./editBody', () => ({
  editBody: async (id: string, change: (b: string) => string) =>
    void edits.push({ id, body: change('Saved text') }),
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
const { rememberPick, takePickDestination } = await import('../images/pickDestination');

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
    expect(edits).toEqual([{ id: 'n1', body: `Saved text\n${LINE}` }]);
  });
});

describe('a pick that came back after Android killed the app', () => {
  it('goes to the note it was picked for, at its caret, not the note open now', () => {
    rememberPick({ kind: 'note', id: 'n1', at: { row: 2, offset: 5 } });
    const n1 = target();
    const other = target();
    const stops = [setPickTarget('n1', n1), setPickTarget('n2', other)];
    const toCapture = vi.fn(() => true);
    routeRecovered([pic], takePickDestination(), toCapture);
    expect(toCapture).not.toHaveBeenCalled();
    expect(other.insert).not.toHaveBeenCalled();
    expect(n1.spotAt).toHaveBeenCalledWith({ row: 2, offset: 5 });
    expect(n1.insert).toHaveBeenCalledWith([LINE], { id: 7, offset: 2 });
    stops.forEach((s) => s());
  });

  it('goes to a note that is closed now at the end of its text', () => {
    rememberPick({ kind: 'note', id: 'n3', at: null });
    routeRecovered([pic], takePickDestination(), () => true);
    expect(edits).toEqual([{ id: 'n3', body: `Saved text\n${LINE}` }]);
  });

  it("goes to the capture it was picked for, or that capture's note once it was saved", () => {
    rememberPick({ kind: 'capture', id: 'cap-1', at: null });
    const toCapture = vi.fn(() => false);
    routeRecovered([pic], takePickDestination(), toCapture);
    expect(toCapture).toHaveBeenCalledWith([pic], { kind: 'capture', id: 'cap-1', at: null });
    expect(edits.map((e) => e.id)).toEqual(['cap-1']);
    // read once
    expect(takePickDestination()).toBeNull();
  });
});
