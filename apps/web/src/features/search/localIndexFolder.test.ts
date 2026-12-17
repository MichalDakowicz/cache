import { beforeEach, describe, expect, it, vi } from 'vitest';

const tables: Record<string, Record<string, unknown>[]> = {};
const engine = {
  rows: async (table: string) => tables[table] ?? [],
  subscribe: () => () => undefined,
};
vi.mock('../sync/syncInstance', () => ({
  getSyncEngine: async () => engine,
  isLocalCopyGone: () => false,
  subscribeLocalCopy: () => () => undefined,
}));

import { searchHere } from './localIndex';

const note = (id: string, folder: string | null, workspace = 'school') => ({
  id,
  title: `homework ${id}`,
  body: '',
  updated_at: '2026-12-01',
  pinned: false,
  workspace_id: workspace,
  folder_id: folder,
  trashed_at: null,
});
const folder = (id: string, parent: string | null = null, deleted: string | null = null) => ({
  id,
  workspace_id: 'school',
  parent_id: parent,
  name: id,
  deleted_at: deleted,
  deleted_contents: deleted ? 'move' : null,
  created_at: '2026-01-01',
  updated_at: 'u',
});
const ws = (id: string, main = false) => ({
  id,
  name: id,
  is_main: main,
  position: 0,
  deleted_at: null,
  deleted_contents: null,
  created_at: '2026-01-01',
  updated_at: 'u',
});

const ids = async (workspace: string | null, at: string | null) =>
  (await searchHere('homework', 10, workspace, at)).map((r) => r.id).sort();

beforeEach(() => {
  tables.workspaces = [ws('main', true), ws('school')];
  tables.folders = [folder('Maths'), folder('Algebra', 'Maths'), folder('Physics')];
  tables.notes = [
    note('top', null),
    note('maths', 'Maths'),
    note('algebra', 'Algebra'),
    note('physics', 'Physics'),
    note('elsewhere', null, 'main'),
  ];
  tables.docs = [];
});

describe('searchHere in a folder', () => {
  it('finds the folder and the folders below it, nothing beside or above', async () => {
    expect(await ids('school', 'Maths')).toEqual(['algebra', 'maths']);
    expect(await ids('school', 'Algebra')).toEqual(['algebra']);
  });
  it('keeps the whole workspace without a folder, and every workspace without either', async () => {
    expect(await ids('school', null)).toEqual(['algebra', 'maths', 'physics', 'top']);
    expect(await ids(null, null)).toContain('elsewhere');
  });
  it('counts what a folder deleted by moving left one level up as that folder\u2019s', async () => {
    tables.folders = [folder('Maths'), folder('Algebra', 'Maths', '2026-12-02'), folder('Physics')];
    expect(await ids('school', 'Maths')).toEqual(['algebra', 'maths']);
  });
});
