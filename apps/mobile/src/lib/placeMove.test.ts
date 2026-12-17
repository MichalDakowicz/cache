import { describe, expect, it, vi } from 'vitest';
import type { Workspace } from '@cache/core';
import { moveWithUndo } from './workspaceMove';

const lab = { id: 'lab', name: 'Home lab' } as Workspace;

function setup(fails = false, now: string | null = 'lab') {
  const work = {
    move: vi.fn(() => (fails ? Promise.reject(new Error('no')) : Promise.resolve())),
  };
  const toast = vi.fn();
  const fail = vi.fn();
  const placeNow = vi.fn(() => Promise.resolve(now));
  return { work, toast, fail, deps: { work, placeNow, toast, fail } };
}

describe('moveWithUndo', () => {
  it('moves, says where, and Undo moves it back', async () => {
    const { deps, work, toast } = setup();
    await moveWithUndo(deps, 'notes', 'n1', lab, 'main');
    expect(work.move).toHaveBeenCalledWith('notes', 'n1', 'lab');
    expect(toast.mock.calls[0]?.[0]).toBe('Moved to Home lab');
    toast.mock.calls[0]?.[1]?.undo?.();
    await new Promise((r) => setTimeout(r));
    expect(work.move).toHaveBeenLastCalledWith('notes', 'n1', 'main');
  });
  it('Undo does nothing once the note is no longer where it was moved, or is gone', async () => {
    for (const now of ['other', null]) {
      const { deps, work, toast } = setup(false, now);
      await moveWithUndo(deps, 'notes', 'n1', lab, 'main');
      toast.mock.calls[0]?.[1]?.undo?.();
      await new Promise((r) => setTimeout(r));
      expect(work.move).toHaveBeenCalledTimes(1);
    }
  });
  it('says just Moved for an unnamed workspace', async () => {
    const { deps, toast } = setup();
    await moveWithUndo(deps, 'notes', 'n1', { id: 'x', name: '' } as Workspace, 'main');
    expect(toast.mock.calls[0]?.[0]).toBe('Moved');
  });
  it('has no Undo when the old place is unknown or the same', async () => {
    const { deps, toast } = setup();
    await moveWithUndo(deps, 'notes', 'n1', lab, null);
    await moveWithUndo(deps, 'notes', 'n1', lab, 'lab');
    expect(toast.mock.calls.map((c) => c[1])).toEqual([{}, {}]);
  });
  it('tells fail instead of toasting when the write is refused', async () => {
    const { deps, toast, fail } = setup(true);
    await moveWithUndo(deps, 'notes', 'n1', lab, 'main');
    expect(fail).toHaveBeenCalledOnce();
    expect(toast).not.toHaveBeenCalled();
  });
});
