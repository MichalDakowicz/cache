import { describe, expect, it } from 'vitest';
import {
  childrenOf,
  descendantsOf,
  flattenTree,
  folderCounts,
  folderFilter,
  folderOf,
  folderOfNew,
  folderPath,
  itemsOfLevel,
  liveFolders,
  moveTree,
  nearestLive,
  parseFolder,
  pathLabel,
  placeLabel,
  planDelete,
  resolvePlace,
  restoreFolderPatch,
  restoredPlace,
  settleFolderRow,
  type Folder,
} from '../src/folders';
import { parseWorkspace, type Workspace } from '../src/workspaces';

const folder = (id: string, over: Record<string, unknown> = {}): Folder =>
  parseFolder({
    id,
    workspace_id: 'school',
    parent_id: null,
    name: id,
    deleted_at: null,
    deleted_contents: null,
    created_at: '2026-12-01',
    updated_at: 'u',
    ...over,
  });
const space = (id: string, over: Record<string, unknown> = {}): Workspace =>
  parseWorkspace({ id, name: id, is_main: false, position: 1, updated_at: 'u', ...over });

const MAIN = space('main', { is_main: true, position: 0, name: 'Main' });
const SCHOOL = space('school', { name: 'School' });
// School › Maths › Algebra, School › History; Maths holds n1, Algebra n2, History n3
const maths = folder('maths', { name: 'Maths' });
const algebra = folder('algebra', { name: 'Algebra', parent_id: 'maths' });
const history = folder('history', { name: 'history' });
const tree = [algebra, history, maths];
const row = (id: string, folder_id: string | null, over: Record<string, unknown> = {}) => ({
  id,
  folder_id,
  workspace_id: 'school',
  trashed_at: null,
  ...over,
});

describe('folders at a level', () => {
  it('lists the live folders of one level by name, whatever the case', () => {
    expect(childrenOf(tree, 'school', null).map((f) => f.id)).toEqual(['history', 'maths']);
    expect(childrenOf(tree, 'school', 'maths').map((f) => f.id)).toEqual(['algebra']);
    expect(childrenOf(tree, 'main', null)).toEqual([]);
  });

  it('skips deleted folders and sorts numbers by value', () => {
    const rows = ['a10', 'a2'].map((name) => ({
      id: name,
      workspace_id: 'w',
      name,
      created_at: '',
      updated_at: 'u',
    }));
    rows.push({
      id: 'gone',
      workspace_id: 'w',
      name: 'a1',
      created_at: '',
      updated_at: 'u',
      deleted_at: 'd',
    } as never);
    expect(liveFolders(rows).map((f) => f.name)).toEqual(['a2', 'a10']);
  });

  it('puts the loose items at the top and a folder holds its own', () => {
    const items = [{ folderId: null }, { folderId: 'maths' }, { folderId: 'algebra' }, {}];
    expect(itemsOfLevel(items, null, tree)).toHaveLength(2);
    expect(itemsOfLevel(items, 'maths', tree)).toHaveLength(1);
  });
});

describe('the path and what is below', () => {
  it('names the way from the workspace', () => {
    expect(pathLabel('School', folderPath('algebra', tree))).toBe('School › Maths › Algebra');
    expect(folderPath(null, tree)).toEqual([]);
    expect(folderPath('unknown', tree)).toEqual([]);
  });

  it('collects every folder below one, not itself, and not a loop forever', () => {
    expect([...descendantsOf('maths', tree)]).toEqual(['algebra']);
    const loop = [folder('a', { parent_id: 'b' }), folder('b', { parent_id: 'a' })];
    expect(descendantsOf('a', loop)).toEqual(new Set(['b']));
    expect(folderPath('a', loop)).toHaveLength(2);
  });

  it('leaves deleted subfolders out', () => {
    const gone = folder('old', { parent_id: 'maths', deleted_at: 'd', deleted_contents: 'move' });
    expect(descendantsOf('maths', [...tree, gone]).has('old')).toBe(false);
  });
});

describe('counts and the delete plan', () => {
  const rows = [
    row('n1', 'maths'),
    row('n2', 'algebra'),
    row('n3', 'history'),
    row('n4', 'maths', { trashed_at: 't' }),
    row('n5', null),
  ];
  it('counts the live items directly in each folder', () => {
    expect(Object.fromEntries(folderCounts(rows, tree))).toEqual({
      maths: 1,
      algebra: 1,
      history: 1,
    });
  });

  it('plans an empty folder without a question', () => {
    expect(planDelete('history', [], tree)).toEqual({ items: 0, folders: 0, ask: false });
  });

  it('counts items and subfolders below a folder, and asks', () => {
    expect(planDelete('maths', rows, tree)).toEqual({ items: 2, folders: 1, ask: true });
  });

  it('asks for a folder that only holds a folder', () => {
    expect(planDelete('maths', [], tree)).toEqual({ items: 0, folders: 1, ask: true });
  });
});

describe('a folder delete that has not come back yet', () => {
  const movedAway = folder('maths', {
    deleted_at: 'd',
    deleted_contents: 'move',
    parent_id: 'outer',
  });
  const outer = folder('outer');
  const trashed = folder('maths', { deleted_at: 'd2', deleted_contents: 'trash' });

  it('moves the items one level up, through every deleted folder', () => {
    expect(settleFolderRow(row('n1', 'maths'), [movedAway, outer])).toMatchObject({
      folder_id: 'outer',
    });
    expect(folderOf({ folderId: 'maths' }, [movedAway, outer])).toBe('outer');
    expect(
      folderOf({ folderId: 'maths' }, [
        folder('maths', { deleted_at: 'd', deleted_contents: 'move' }),
      ]),
    ).toBeNull();
    expect(nearestLive('algebra', [algebra, movedAway, outer])).toBe('algebra');
  });

  it('trashes the items of a folder deleted with its items, and keeps what was already there', () => {
    expect(settleFolderRow(row('n1', 'maths'), [trashed])).toMatchObject({ trashed_at: 'd2' });
    expect(settleFolderRow(row('n1', 'maths', { trashed_at: 't' }), [trashed])).toMatchObject({
      trashed_at: 't',
      folder_id: 'maths',
    });
    expect(folderOf({ folderId: 'maths' }, [trashed])).toBe('gone');
    expect(itemsOfLevel([{ folderId: 'maths' }], 'maths', [trashed])).toEqual([]);
    expect(folderCounts([row('n1', 'maths')], [trashed]).size).toBe(0);
  });

  it('leaves a row in a folder this device does not know alone', () => {
    const r = row('n1', 'new');
    expect(settleFolderRow(r, [])).toBe(r);
  });
});

describe('restoring and naming the place', () => {
  const oldMaths = folder('maths', {
    deleted_at: 'd',
    deleted_contents: 'trash',
    parent_id: 'outer',
  });
  const outer = folder('outer');

  it('goes back to the folder, else the nearest folder above it, else the workspace top', () => {
    const live = [SCHOOL, MAIN];
    expect(restoredPlace({ workspaceId: 'school', folderId: 'maths' }, live, tree)).toEqual({
      workspaceId: 'school',
      folderId: 'maths',
    });
    expect(
      restoredPlace({ workspaceId: 'school', folderId: 'maths' }, live, [oldMaths, outer]),
    ).toEqual({
      workspaceId: 'school',
      folderId: 'outer',
    });
    const allGone = [oldMaths, { ...outer, deletedAt: 'd', deletedContents: 'move' as const }];
    expect(restoredPlace({ workspaceId: 'school', folderId: 'maths' }, live, allGone)).toEqual({
      workspaceId: 'school',
      folderId: null,
    });
  });

  it('falls back to Main, and drops a folder that did not follow', () => {
    const gone = space('school', { deleted_at: 'd', deleted_contents: 'trash' });
    expect(restoredPlace({ workspaceId: 'school', folderId: 'maths' }, [gone, MAIN], tree)).toEqual(
      {
        workspaceId: 'main',
        folderId: null,
      },
    );
    const followed = [folder('maths', { workspace_id: 'main' })];
    expect(
      restoredPlace({ workspaceId: 'school', folderId: 'maths' }, [gone, MAIN], followed),
    ).toEqual({
      workspaceId: 'main',
      folderId: 'maths',
    });
  });

  it('writes the folder only when it changes', () => {
    expect(
      restoreFolderPatch({ workspaceId: 'school', folderId: 'maths' }, [SCHOOL], tree),
    ).toEqual({});
    expect(
      restoreFolderPatch({ workspaceId: 'school', folderId: 'maths' }, [SCHOOL], [oldMaths]),
    ).toEqual({
      folder_id: null,
    });
    expect(restoreFolderPatch({ workspaceId: 'school' }, [SCHOOL], tree)).toEqual({});
  });

  it('names the place of a card, deleted folders included for the trash', () => {
    const all = [SCHOOL, MAIN];
    expect(placeLabel({ workspaceId: 'school', folderId: 'algebra' }, all, tree)).toBe(
      'School › Maths › Algebra',
    );
    expect(placeLabel({ workspaceId: 'school', folderId: null }, all, tree)).toBe('School');
    expect(
      placeLabel({ workspaceId: 'school', folderId: 'maths', trashedAt: 't' }, all, [oldMaths]),
    ).toBe('School › maths');
  });
});

describe('the move picker', () => {
  const live = [MAIN, SCHOOL];
  it('nests the folders of each workspace by name and marks where the item is', () => {
    const picker = moveTree(live, tree, { workspaceId: 'school', folderId: 'algebra' });
    expect(picker.map((n) => n.here)).toEqual([false, false]);
    expect(picker[1]?.folders.map((n) => n.folder.id)).toEqual(['history', 'maths']);
    expect(picker[1]?.folders[1]?.children[0]).toMatchObject({ depth: 2, here: true });
    expect(moveTree(live, tree, { workspaceId: 'main', folderId: null })[0]?.here).toBe(true);
  });

  it('flattens it top to bottom', () => {
    const rows = flattenTree(moveTree(live, tree, { workspaceId: 'main', folderId: null }));
    expect(
      rows.map((r) => (r.kind === 'workspace' ? r.node.workspace.id : r.node.folder.id)),
    ).toEqual(['main', 'school', 'history', 'maths', 'algebra']);
  });

  it('keeps a folder out of itself and what is below it, and in its workspace', () => {
    const picker = moveTree(live, tree, { workspaceId: 'school', folderId: null, folder: 'maths' });
    expect(picker.map((n) => n.workspace.id)).toEqual(['school']);
    expect(picker[0]?.folders.map((n) => n.folder.id)).toEqual(['history']);
  });
});

describe('the remembered place', () => {
  const spaces = [MAIN, SCHOOL];
  it('keeps a workspace and folder that are alive', () => {
    expect(resolvePlace('school', 'maths', spaces, tree)).toEqual({
      workspace: 'school',
      folder: 'maths',
    });
  });
  it('falls back to the workspace top when the folder is gone, deleted or elsewhere', () => {
    expect(resolvePlace('school', 'nope', spaces, tree)).toEqual({
      workspace: 'school',
      folder: null,
    });
    const dead = [folder('maths', { deleted_at: 'd' })];
    expect(resolvePlace('school', 'maths', spaces, dead).folder).toBeNull();
    expect(resolvePlace('main', 'maths', spaces, tree)).toEqual({
      workspace: 'main',
      folder: null,
    });
  });
  it('falls back to Main with its top when the workspace is gone', () => {
    expect(resolvePlace('old', 'maths', spaces, tree)).toEqual({ workspace: 'main', folder: null });
  });
  it('makes a new item at the top without a folder_id', () => {
    expect(folderOfNew(null)).toEqual({});
    expect(folderOfNew('maths')).toEqual({ folder_id: 'maths' });
  });
});

describe('a local folder scope', () => {
  it('keeps the folder and everything below it', () => {
    const keep = folderFilter('maths', tree);
    expect(
      [row('a', 'maths'), row('b', 'algebra'), row('c', 'history'), row('d', null)].map(keep),
    ).toEqual([true, true, false, false]);
  });
  it('keeps everything without a folder', () => {
    expect(folderFilter(null, tree)(row('d', null))).toBe(true);
  });
  it('already sees a delete that moved the item up', () => {
    const outer = folder('outer');
    const deleted = folder('maths', {
      deleted_at: 'd',
      deleted_contents: 'move',
      parent_id: 'outer',
    });
    expect(folderFilter('outer', [outer, deleted])(row('a', 'maths'))).toBe(true);
    expect(folderFilter('maths', [outer, deleted])(row('a', 'maths'))).toBe(false);
  });
});
