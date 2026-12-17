import { describe, expect, it } from 'vitest';
import type { Folder } from '@cache/core';
import { upFrom } from './folderUp';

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
