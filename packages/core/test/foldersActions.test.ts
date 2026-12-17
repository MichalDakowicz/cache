import { describe, expect, it, vi } from 'vitest';
import {
  createFolderActions,
  folderDeleteSub,
  folderDeletedText,
  folderDeleteTitle,
  folderTreeCounts,
  liveFolders,
  parseFolder,
  type FolderWork,
  type SyncEngine,
} from '../src/index';

const row = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  updated_at: 'u',
  created_at: '2026-01-01',
  ...extra,
});
const folder = (id: string, parent: string | null, extra: Record<string, unknown> = {}) =>
  row(id, { workspace_id: 'school', parent_id: parent, name: id, ...extra });

const tree = [folder('Maths', null), folder('Algebra', 'Maths'), folder('Geometry', 'Maths')];
const item = (id: string, at: string | null, extra: Record<string, unknown> = {}) =>
  row(id, { workspace_id: 'school', folder_id: at, ...extra });

function setup(rows: Record<string, ReturnType<typeof row>[]>) {
  const work = {
    list: vi.fn(),
    create: vi.fn(async (_w: string, _p: string | null, name = '') => ({ id: 'new', name })),
    rename: vi.fn(async () => undefined),
    move: vi.fn(async () => undefined),
    remove: vi.fn(async () => undefined),
    restore: vi.fn(async () => undefined),
    moveItem: vi.fn(async () => undefined),
  };
  const deps = {
    work: work as unknown as FolderWork,
    getEngine: async () => ({ rows: async (t: string) => rows[t] ?? [] }) as unknown as SyncEngine,
    toast: vi.fn(),
    openDelete: vi.fn(),
    fail: vi.fn(),
  };
  return { work, deps, actions: createFolderActions(deps) };
}
const rows = {
  workspaces: [row('main', { name: 'Main', is_main: true }), row('school', { name: 'School' })],
  folders: tree,
  notes: [] as ReturnType<typeof row>[],
  docs: [] as ReturnType<typeof row>[],
};

describe('folderTreeCounts', () => {
  it('counts a folder with everything below it, as the pill shows', () => {
    const items = [
      ...[1, 2, 3, 4].map((n) => item(`m${n}`, 'Maths')),
      ...[1, 2, 3, 4, 5].map((n) => item(`a${n}`, 'Algebra')),
      ...[1, 2, 3].map((n) => item(`g${n}`, 'Geometry')),
      item('trashed', 'Maths', { trashed_at: 'x' }),
      item('top', null),
    ];
    const counts = folderTreeCounts(items, liveFolders(tree));
    expect(counts.get('Maths')).toBe(12);
    expect(counts.get('Algebra')).toBe(5);
  });
  it('counts what a folder deleted by moving held in the one above', () => {
    const all = [
      folder('Maths', null),
      folder('Algebra', 'Maths', { deleted_at: 'x', deleted_contents: 'move' }),
    ].map(parseFolder);
    const counts = folderTreeCounts([item('a', 'Algebra')], all);
    expect(counts.get('Maths')).toBe(1);
    expect(counts.has('Algebra')).toBe(false);
  });
});

describe('folderTreeCounts at scale', () => {
  it('counts a deep chain and a folder under a deleted one in one pass', () => {
    const chain = Array.from({ length: 40 }, (_, i) =>
      folder(`f${i}`, i === 0 ? null : `f${i - 1}`),
    );
    const all = [...chain, folder('orphan', 'gone')].map(parseFolder);
    const counts = folderTreeCounts([item('a', 'f39'), item('b', 'f10'), item('c', 'orphan')], all);
    expect(counts.get('f0')).toBe(2);
    expect(counts.get('f10')).toBe(2);
    expect(counts.get('f11')).toBe(1);
    expect(counts.get('orphan')).toBe(1);
  });
});

describe('copy', () => {
  it('names the folder and counts what is in it', () => {
    expect(folderDeleteTitle('Maths')).toBe('Delete “Maths”?');
    expect(folderDeleteTitle('')).toBe('Delete this folder?');
    expect(folderDeleteSub(12, 2)).toBe(
      '12 notes and docs are in it and its 2 folders. What should happen to them?',
    );
    expect(folderDeleteSub(1, 1)).toBe(
      '1 note or doc is in it and its 1 folder. What should happen to them?',
    );
    expect(folderDeleteSub(0, 2)).toBe('2 folders are in it. What should happen to them?');
    expect(folderDeleteSub(0, 1)).toBe('1 folder is in it. What should happen to them?');
    expect(folderDeletedText('move', 12, 'School')).toBe('Folder deleted · 12 moved up to School');
    expect(folderDeletedText('trash', 12, 'School')).toBe('Folder deleted · 30 days to undo');
  });
});

describe('create', () => {
  it('makes a trimmed folder and leaves the view alone', async () => {
    const { actions, work, deps } = setup(rows);
    await actions.create('school', 'Maths', '  Notes ');
    expect(work.create).toHaveBeenCalledWith('school', 'Maths', 'Notes');
    expect(deps.toast).not.toHaveBeenCalled();
  });
  it('moves the item in from a Move list and says so', async () => {
    const { actions, work, deps } = setup(rows);
    await actions.create('school', null, 'Lab', { table: 'notes', id: 'n1' });
    expect(work.moveItem).toHaveBeenCalledWith('notes', 'n1', { folder: 'new' });
    expect(deps.toast).toHaveBeenCalledWith('Moved to Lab');
  });
  it('tells fail about an error instead of throwing', async () => {
    const { actions, work, deps } = setup(rows);
    work.create.mockRejectedValueOnce(new Error('no'));
    await actions.create('school', null, 'x');
    expect(deps.fail).toHaveBeenCalledOnce();
  });
});

describe('moveItem', () => {
  it('moves and says where', async () => {
    const { actions, work, deps } = setup(rows);
    await actions.moveItem('docs', 'd1', { folder: 'Maths' }, 'Maths');
    expect(work.moveItem).toHaveBeenCalledWith('docs', 'd1', { folder: 'Maths' });
    expect(deps.toast).toHaveBeenCalledWith('Moved to Maths');
  });
});

describe('askDelete', () => {
  it('deletes an empty folder at once, with an Undo that restores it', async () => {
    const { actions, work, deps } = setup(rows);
    await actions.askDelete('Geometry');
    expect(work.remove).toHaveBeenCalledWith('Geometry', 'move');
    const [text, options] = deps.toast.mock.calls[0] ?? [];
    expect(text).toBe('Folder deleted');
    options?.undo?.();
    await Promise.resolve();
    expect(work.restore).toHaveBeenCalledWith('Geometry');
  });
  it('asks when there are items or folders in it', async () => {
    const { actions, work, deps } = setup({ ...rows, notes: [item('n', 'Algebra')] });
    await actions.askDelete('Maths');
    expect(work.remove).not.toHaveBeenCalled();
    expect(deps.openDelete).toHaveBeenCalledWith('Maths', { items: 1, folders: 2, ask: true });
  });
});

describe('remove', () => {
  it('says where the items went up to: the parent folder, else the workspace', async () => {
    const a = setup(rows);
    await a.actions.remove('Algebra', 'move', 5);
    expect(a.deps.toast).toHaveBeenCalledWith('Folder deleted · 5 moved up to Maths');
    const b = setup(rows);
    await b.actions.remove('Maths', 'move', 12);
    expect(b.deps.toast).toHaveBeenCalledWith('Folder deleted · 12 moved up to School');
    const c = setup(rows);
    await c.actions.remove('Maths', 'trash', 12);
    expect(c.deps.toast).toHaveBeenCalledWith('Folder deleted · 30 days to undo');
  });
});
