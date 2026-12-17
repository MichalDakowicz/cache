import { describe, expect, it } from 'vitest';
import type { Folder, Workspace } from '@cache/core';
import { dropPlan, parseDrop } from './dropPlan';

const ws = (id: string, isMain = false, deletedAt: string | null = null): Workspace => ({
  id,
  name: id,
  isMain,
  position: 0,
  deletedAt,
  deletedContents: null,
  createdAt: 'c',
  updatedAt: 'u',
});
const fo = (
  id: string,
  parentId: string | null = null,
  deletedAt: string | null = null,
): Folder => ({
  id,
  workspaceId: 'school',
  parentId,
  name: id,
  deletedAt,
  deletedContents: null,
  createdAt: 'c',
  updatedAt: 'u',
});
const spaces = [ws('main', true), ws('school')];
const folders = [fo('Maths'), fo('Algebra', 'Maths'), fo('Old', null, 'x')];

describe('parseDrop', () => {
  it('reads a folder or a workspace', () => {
    expect(parseDrop('folder:abc')).toEqual({ kind: 'folder', id: 'abc' });
    expect(parseDrop('workspace:w:1')).toEqual({ kind: 'workspace', id: 'w:1' });
  });
  it('refuses anything else', () => {
    for (const v of [undefined, '', 'folder:', 'note:1', 'x']) expect(parseDrop(v)).toBeNull();
  });
});

describe('dropPlan', () => {
  const loose = { workspaceId: 'school', folderId: null };
  const inMaths = { workspaceId: 'school', folderId: 'Maths' };
  it('moves into a folder', () => {
    expect(dropPlan(loose, { kind: 'folder', id: 'Maths' }, spaces, folders)).toEqual({
      to: { folder: 'Maths' },
      name: 'Maths',
    });
  });
  it('does nothing for the folder the item is already in', () => {
    expect(dropPlan(inMaths, { kind: 'folder', id: 'Maths' }, spaces, folders)).toBeNull();
  });
  it('does nothing for a folder that is gone or deleted', () => {
    expect(dropPlan(loose, { kind: 'folder', id: 'Old' }, spaces, folders)).toBeNull();
    expect(dropPlan(loose, { kind: 'folder', id: 'nope' }, spaces, folders)).toBeNull();
  });
  it('moves up to the top of the workspace', () => {
    expect(dropPlan(inMaths, { kind: 'workspace', id: 'school' }, spaces, folders)).toEqual({
      to: { workspace: 'school' },
      name: 'school',
    });
  });
  it('does nothing for the top it is already at', () => {
    expect(dropPlan(loose, { kind: 'workspace', id: 'school' }, spaces, folders)).toBeNull();
  });
  it('sees an item with no workspace as Main', () => {
    expect(dropPlan({}, { kind: 'workspace', id: 'main' }, spaces, folders)).toBeNull();
  });
  it('follows a folder deleted by moving: the item is already at the level above', () => {
    const gone = [fo('Maths'), fo('Algebra', 'Maths', 'x')];
    gone[1] = { ...gone[1]!, deletedContents: 'move' };
    expect(
      dropPlan(
        { workspaceId: 'school', folderId: 'Algebra' },
        { kind: 'folder', id: 'Maths' },
        spaces,
        gone,
      ),
    ).toBeNull();
  });
});
