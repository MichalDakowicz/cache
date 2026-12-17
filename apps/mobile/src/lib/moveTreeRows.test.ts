import { describe, expect, it } from 'vitest';
import { moveTree, type Folder, type Workspace } from '@cache/core';
import { moveRows } from './moveTreeRows';

const w = (id: string, isMain = false): Workspace =>
  ({ id, name: id, isMain, deletedAt: null }) as Workspace;
const f = (id: string, parentId: string | null): Folder =>
  ({
    id,
    parentId,
    workspaceId: 'school',
    name: id,
    deletedAt: null,
    deletedContents: null,
  }) as Folder;

const folders = [f('Maths', null), f('Algebra', 'Maths'), f('Physics', null)];
const counts = {
  workspaces: new Map([['school', 31]]),
  folders: new Map([
    ['Maths', 12],
    ['Algebra', 5],
  ]),
};

describe('moveRows', () => {
  it('lists each workspace with its folders under it, one level in each, with counts', () => {
    const rows = moveRows(
      moveTree([w('main', true), w('school')], folders, { workspaceId: 'main', folderId: null }),
      counts,
    );
    expect(rows.map((r) => [r.name, r.depth, r.count])).toEqual([
      ['main', 0, 0],
      ['school', 0, 31],
      ['Maths', 1, 12],
      ['Algebra', 2, 5],
      ['Physics', 1, 0],
    ]);
  });
  it('marks the place the item is in', () => {
    const at = (workspaceId: string, folderId: string | null) =>
      moveRows(moveTree([w('main', true), w('school')], folders, { workspaceId, folderId }), counts)
        .filter((r) => r.here)
        .map((r) => r.key);
    expect(at('main', null)).toEqual(['w:main']);
    expect(at('school', 'Algebra')).toEqual(['f:Algebra']);
  });
});
