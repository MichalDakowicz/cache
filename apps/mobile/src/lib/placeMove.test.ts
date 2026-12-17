import { describe, expect, it, vi } from 'vitest';
import type { Folder, Target, Workspace } from '@cache/core';
import { moveWithUndo, sameSpot, spotOf } from './placeMove';

const lab: Target = { workspace: 'lab' };
const maths: Target = { folder: 'maths' };

function setup(fails = false, now: Target | null = maths) {
  const work = {
    moveItem: vi.fn(() => (fails ? Promise.reject(new Error('no')) : Promise.resolve())),
  };
  const toast = vi.fn();
  const fail = vi.fn();
  const spotNow = vi.fn(() => Promise.resolve(now));
  return { work, toast, fail, deps: { work, spotNow, toast, fail } };
}
const later = () => new Promise((r) => setTimeout(r));

describe('moveWithUndo', () => {
  it('moves, says where, and Undo moves it back', async () => {
    const { deps, work, toast } = setup();
    await moveWithUndo(deps, 'notes', 'n1', maths, 'Maths', lab);
    expect(work.moveItem).toHaveBeenCalledWith('notes', 'n1', maths);
    expect(toast.mock.calls[0]?.[0]).toBe('Moved to Maths');
    toast.mock.calls[0]?.[1]?.undo?.();
    await later();
    expect(work.moveItem).toHaveBeenLastCalledWith('notes', 'n1', lab);
  });
  it('Undo does nothing once the item is no longer where it was moved, or is gone', async () => {
    for (const now of [lab, null]) {
      const { deps, work, toast } = setup(false, now);
      await moveWithUndo(deps, 'notes', 'n1', maths, 'Maths', lab);
      toast.mock.calls[0]?.[1]?.undo?.();
      await later();
      expect(work.moveItem).toHaveBeenCalledTimes(1);
    }
  });
  it('says just Moved for an unnamed place', async () => {
    const { deps, toast } = setup();
    await moveWithUndo(deps, 'docs', 'd1', maths, '', lab);
    expect(toast.mock.calls[0]?.[0]).toBe('Moved');
  });
  it('has no Undo when the old place is unknown or the same', async () => {
    const { deps, toast } = setup();
    await moveWithUndo(deps, 'notes', 'n1', maths, 'Maths', null);
    await moveWithUndo(deps, 'notes', 'n1', maths, 'Maths', maths);
    expect(toast.mock.calls.map((c) => c[1])).toEqual([{}, {}]);
  });
  it('tells fail instead of toasting when the write is refused', async () => {
    const { deps, toast, fail } = setup(true);
    await moveWithUndo(deps, 'notes', 'n1', maths, 'Maths', lab);
    expect(fail).toHaveBeenCalledOnce();
    expect(toast).not.toHaveBeenCalled();
  });
});

const w = (id: string, isMain = false): Workspace =>
  ({ id, name: id, isMain, deletedAt: null }) as Workspace;
const f = (id: string, deletedAt: string | null = null): Folder =>
  ({
    id,
    workspaceId: 'lab',
    parentId: null,
    name: id,
    deletedAt,
    deletedContents: 'move',
  }) as Folder;

describe('spotOf', () => {
  const spaces = [w('main', true), w('lab')];
  it('is the folder, or the workspace top, or Main without a workspace', () => {
    expect(spotOf({ workspaceId: 'lab', folderId: 'maths' }, spaces, [f('maths')])).toEqual(maths);
    expect(spotOf({ workspaceId: 'lab', folderId: null }, spaces, [])).toEqual(lab);
    expect(spotOf({ workspaceId: null }, spaces, [])).toEqual({ workspace: 'main' });
  });
  it('walks up from a deleted folder, and is unknown with no workspaces yet', () => {
    expect(spotOf({ workspaceId: 'lab', folderId: 'maths' }, spaces, [f('maths', 'x')])).toEqual(
      lab,
    );
    expect(spotOf({ workspaceId: null }, [], [])).toBeNull();
  });
});

describe('sameSpot', () => {
  it('compares kind and id', () => {
    expect(sameSpot(maths, { folder: 'maths' })).toBe(true);
    expect(sameSpot(maths, { workspace: 'maths' })).toBe(false);
    expect(sameSpot(lab, { workspace: 'lab' })).toBe(true);
  });
});
