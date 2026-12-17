import { describe, expect, it } from 'vitest';
import type { Workspace } from '../workspaces/model';
import type { Folder } from './model';
import { pickScope } from './pickScope';

const ws = (id: string, isMain = false): Workspace => ({
  id,
  name: id,
  isMain,
  position: 0,
  deletedAt: null,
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
const at = { workspace: 'school', folder: 'Algebra' };

describe('pickScope', () => {
  it('shows This folder and targets that folder, from the same list', () => {
    const folders = [fo('Maths'), fo('Algebra', 'Maths')];
    expect(pickScope('folder', at, spaces, folders, true, 'Algebra')).toEqual({
      choice: 'folder',
      place: { workspace: 'school', folder: 'Algebra' },
    });
  });
  it('shows the workspace and targets the parent when the folder is deleted, never one without the other', () => {
    const folders = [fo('Maths'), fo('Algebra', 'Maths', 'x')];
    // the screen's own resolution already read the parent; the control follows the target
    expect(pickScope('folder', at, spaces, folders, true, 'Maths')).toEqual({
      choice: 'folder',
      place: { workspace: 'school', folder: 'Maths' },
    });
    // the open folder resolved to the top while the stored scope still says folder
    expect(pickScope('folder', at, spaces, [fo('Algebra', null, 'x')], true, null)).toEqual({
      choice: 'this',
      place: { workspace: 'school', folder: null },
    });
  });
  it('keeps the target pending while the folder is not on this device, and shows what was chosen', () => {
    const out = pickScope('folder', at, spaces, [], false, null);
    expect(out.place).toBeUndefined();
    expect(out.choice).toBe('this');
    expect(pickScope('folder', at, spaces, [], false, 'Algebra').choice).toBe('folder');
  });
  it('honours All inside a folder with only Main', () => {
    const only = [ws('main', true)];
    const out = pickScope(
      'all',
      { workspace: 'main', folder: 'f' },
      only,
      [{ ...fo('f'), workspaceId: 'main' }],
      true,
      'f',
    );
    expect(out).toEqual({ choice: 'all', place: { workspace: null, folder: null } });
  });
});
