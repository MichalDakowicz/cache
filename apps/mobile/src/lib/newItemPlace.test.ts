import { describe, expect, it } from 'vitest';
import type { Folder, Workspace } from '@cache/core';
import { placeOfNewItem } from './newItemPlace';

const w = (id: string, isMain = false): Workspace =>
  ({ id, name: id, isMain, deletedAt: null }) as Workspace;
const f = (id: string, deletedAt: string | null = null): Folder =>
  ({
    id,
    workspaceId: 'school',
    parentId: null,
    name: id,
    deletedAt,
    deletedContents: 'move',
  }) as Folder;
const spaces = [w('main', true), w('school')];

describe('placeOfNewItem', () => {
  it('lands in the open folder of the workspace shown', () => {
    expect(placeOfNewItem('school', 'Maths', spaces, [f('Maths')])).toEqual({
      workspace_id: 'school',
      folder_id: 'Maths',
    });
  });
  it('has no folder at the top, for a deleted folder, or one of another workspace', () => {
    expect(placeOfNewItem('school', null, spaces, [f('Maths')])).toEqual({
      workspace_id: 'school',
    });
    expect(placeOfNewItem('school', 'Maths', spaces, [f('Maths', 'x')])).toEqual({
      workspace_id: 'school',
    });
    expect(placeOfNewItem('main', 'Maths', spaces, [f('Maths')])).toEqual({ workspace_id: 'main' });
  });
  it('is empty while no workspace is known', () => {
    expect(placeOfNewItem(null, 'Maths', [], [f('Maths')])).toEqual({});
  });
});
