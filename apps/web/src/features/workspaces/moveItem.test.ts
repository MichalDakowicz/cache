import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MenuItem } from '../../ui/menuStore';

const tables: Record<string, Record<string, unknown>[]> = {};
vi.mock('../sync/syncInstance', () => ({
  getSyncEngine: async () => ({ rows: async (t: string) => tables[t] ?? [] }),
}));
const moveItemTo = vi.fn(async () => undefined);
vi.mock('../folders/folderWork', () => ({
  moveItemTo: (...a: unknown[]) => moveItemTo(...(a as [])),
}));
vi.mock('./workspaceSheetStore', () => ({ openWorkspaceSheet: vi.fn() }));
const menus: MenuItem[][] = [];
vi.mock('../../ui/menuStore', async (orig) => ({
  ...(await orig<typeof import('../../ui/menuStore')>()),
  openContextMenu: (items: MenuItem[]) => void menus.push(items),
  contextMenuAt: () => ({ x: 1, y: 2 }),
}));

import { moveItem } from './moveItem';

const ws = (id: string, main = false) => ({
  id,
  name: id,
  is_main: main,
  position: main ? 0 : 1,
  deleted_at: null,
  deleted_contents: null,
  created_at: 'c',
  updated_at: 'u',
});
const fo = (id: string, deleted: string | null = null) => ({
  id,
  workspace_id: 'school',
  parent_id: null,
  name: id,
  deleted_at: deleted,
  deleted_contents: deleted ? 'trash' : null,
  created_at: 'c',
  updated_at: 'u',
});

const labelled = (label: string) =>
  menus[menus.length - 1]?.find((m) => m.kind === 'item' && m.label === label);
const pick = async (label: string) => {
  const found = labelled(label);
  if (found?.kind === 'item') found.onSelect();
  await new Promise((r) => setTimeout(r, 0));
};
const openFrom = async (placing: { workspaceId: string; folderId: string | null }) => {
  const entry = moveItem('notes', 'n1', 'Note', placing);
  if (entry.kind === 'item') entry.onSelect();
  await new Promise((r) => setTimeout(r, 0));
};

beforeEach(() => {
  menus.length = 0;
  moveItemTo.mockClear();
  tables.workspaces = [ws('main', true), ws('school')];
  tables.folders = [fo('Maths')];
  tables.notes = [];
  tables.docs = [];
});

describe('Move to…', () => {
  it('moves a note out of a folder to the top of its workspace by clearing the folder', async () => {
    await openFrom({ workspaceId: 'school', folderId: 'Maths' });
    await pick('school');
    expect(moveItemTo).toHaveBeenCalledWith('notes', 'n1', { workspace: 'school' }, 'school');
  });
  it('moves into a folder', async () => {
    await openFrom({ workspaceId: 'school', folderId: null });
    await pick('Maths');
    expect(moveItemTo).toHaveBeenCalledWith('notes', 'n1', { folder: 'Maths' }, 'Maths');
  });
  it('does not move into a folder another device deleted meanwhile, and shows the picker again', async () => {
    await openFrom({ workspaceId: 'school', folderId: null });
    tables.folders = [fo('Maths', '2026-12-17')];
    await pick('Maths');
    expect(moveItemTo).not.toHaveBeenCalled();
    expect(menus).toHaveLength(2);
    expect(labelled('Maths')).toBeUndefined();
  });
  it('does not move to a workspace that was deleted meanwhile', async () => {
    await openFrom({ workspaceId: 'main', folderId: null });
    tables.workspaces = [ws('main', true), { ...ws('school'), deleted_at: '2026-12-17' }];
    await pick('school');
    expect(moveItemTo).not.toHaveBeenCalled();
    expect(menus).toHaveLength(2);
  });
});
