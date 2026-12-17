import { describe, expect, it } from 'vitest';
import type { Folder, Workspace } from '@cache/core';
import { resultPlace } from './usePlaceNames';

const ws = (id: string, name: string, isMain = false): Workspace => ({
  id,
  name,
  isMain,
  position: 0,
  deletedAt: null,
  deletedContents: null,
  createdAt: 'c',
  updatedAt: 'u',
});
const fo = (id: string, parentId: string | null, name: string): Folder => ({
  id,
  workspaceId: 'school',
  parentId,
  name,
  deletedAt: null,
  deletedContents: null,
  createdAt: 'c',
  updatedAt: 'u',
});
const spaces = [ws('main', 'Main', true), ws('school', 'School')];
const folders = [fo('m', null, 'Maths'), fo('a', 'm', 'Algebra')];

describe('resultPlace', () => {
  it('names the path of a result in a folder, under every scope', () => {
    const row = { workspace_id: 'school', folder_id: 'a' };
    expect(resultPlace(row, true, spaces, folders)).toBe('School › Maths › Algebra');
    expect(resultPlace(row, false, spaces, folders)).toBe('School › Maths › Algebra');
  });
  it('names the workspace of a top-level result only under All', () => {
    const row = { workspace_id: 'school', folder_id: null };
    expect(resultPlace(row, true, spaces, folders)).toBe('School');
    expect(resultPlace(row, false, spaces, folders)).toBeUndefined();
  });
  it('reads a row with no workspace as Main', () => {
    expect(resultPlace({}, true, spaces, folders)).toBe('Main');
  });
});
