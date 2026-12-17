import { describe, expect, it } from 'vitest';
import type { Folder } from '@cache/core';
import { backTarget, upFrom } from './folderUp';

const f = (id: string, parentId: string | null, deletedAt: string | null = null): Folder =>
  ({ id, parentId, workspaceId: 'w', name: id, deletedAt, deletedContents: 'move' }) as Folder;
const tree = [f('Maths', null), f('Algebra', 'Maths'), f('Homework', 'Algebra')];

describe('upFrom', () => {
  it('has no level above the workspace top', () => {
    expect(upFrom(null, tree)).toBeUndefined();
  });
  it('goes to the parent, or the workspace top from a top folder', () => {
    expect(upFrom('Homework', tree)).toBe('Algebra');
    expect(upFrom('Maths', tree)).toBeNull();
  });
  it('skips a parent that is deleted', () => {
    expect(upFrom('Homework', [tree[0]!, f('Algebra', 'Maths', 'x'), tree[2]!])).toBe('Maths');
  });
});

describe('backTarget', () => {
  it('goes up a level while unlocked and not capturing', () => {
    expect(backTarget('Maths', { unlocked: true, capturing: false })).toBe('Maths');
    expect(backTarget(null, { unlocked: true, capturing: false })).toBeNull();
  });
  it('passes while locked, while the capture bar is open, or at the top', () => {
    expect(backTarget('Maths', { unlocked: false, capturing: false })).toBeUndefined();
    expect(backTarget('Maths', { unlocked: true, capturing: true })).toBeUndefined();
    expect(backTarget(undefined, { unlocked: true, capturing: false })).toBeUndefined();
  });
});
