import { describe, expect, it, vi } from 'vitest';

vi.mock('../lock/lockStore', () => ({ onEnterOpen: () => () => {}, isOpen: () => true }));
vi.mock('../images/pickGuard', () => ({ whenOpen: (fn: () => void) => fn() }));
vi.mock('../sync/syncInstance', () => ({ sessionGuard: () => () => true }));
vi.mock('../notes/saveToast', () => ({ failKind: () => 'local', toastSaveFailure: vi.fn() }));
const out: string[] = [];
vi.mock('../notes/editBody', () => ({
  editBody: async (_id: string, change: (b: string) => string) => void out.push(change('a\nb\nc')),
}));
vi.mock('../images/addPicked', () => ({ addPicked: () => {} }));

const { commitDocLines } = await import('./docPicks');

const PIC = '![](cache-image:11111111-1111-4111-8111-111111111111)';

describe('where a doc picture lands', () => {
  it('is worked out when the change runs, so lines that shifted meanwhile are followed', () => {
    const ids = [10, 11, 12];
    const find = () => {
      const at = ids.indexOf(11);
      return at < 0 ? null : at;
    };
    commitDocLines('d1', [PIC], find);
    expect(out.pop()).toBe(`a\nb\n${PIC}\nc`);
    // the caret line "b" (id 11) moved to the top before the change ran
    ids.splice(0, 3, 11, 10, 12);
    commitDocLines('d1', [PIC], find);
    expect(out.pop()).toBe(`a\n${PIC}\nb\nc`);
  });

  it('goes to the end when its line is gone', () => {
    commitDocLines('d1', [PIC], () => null);
    expect(out.pop()).toBe(`a\nb\nc\n${PIC}`);
  });
});
