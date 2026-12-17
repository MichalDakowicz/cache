import { describe, expect, it, vi } from 'vitest';
import { moveTree, type Folder, type Workspace } from '@cache/core';
import type { MenuItem } from '../ui/menuStore';
import { moveMenu, workspaceMenu } from './workspaceMenus';

const ws = (id: string, name: string, isMain = false): Workspace => ({
  id,
  name,
  isMain,
  position: 0,
  deletedAt: null,
  deletedContents: null,
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
});
const main = ws('main', 'Main', true);
const matro = ws('matro', 'Matro release');
const lab = ws('lab', 'Home lab');
const items = (menu: MenuItem[]) => menu.flatMap((m) => (m.kind === 'item' ? [m] : []));
const labels = (menu: MenuItem[]) => items(menu).map((m) => m.label);

describe('the menu of a switcher row', () => {
  it('offers Rename and a danger Delete… on a workspace', () => {
    const menu = workspaceMenu(matro, vi.fn(), vi.fn());
    expect(menu[0]).toEqual({ kind: 'head', text: 'Matro release' });
    expect(items(menu).map((m) => [m.label, m.keys, m.danger])).toEqual([
      ['Rename', 'F2', false],
      ['Delete…', 'Del', true],
    ]);
  });
  it('never offers Delete on Main', () => {
    expect(labels(workspaceMenu(main, vi.fn(), vi.fn()))).toEqual(['Rename']);
  });
  it('heads an unnamed workspace as Workspace', () => {
    expect(workspaceMenu(ws('x', ''), vi.fn(), vi.fn())[0]).toEqual({
      kind: 'head',
      text: 'Workspace',
    });
  });
  it('runs what it was given', () => {
    const [rename, remove] = [vi.fn(), vi.fn()];
    items(workspaceMenu(matro, rename, remove)).forEach((m) => m.onSelect());
    expect(rename).toHaveBeenCalledOnce();
    expect(remove).toHaveBeenCalledOnce();
  });
});

const folder = (id: string, parentId: string | null, name = id): Folder => ({
  id,
  workspaceId: 'matro',
  parentId,
  name,
  deletedAt: null,
  deletedContents: null,
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
});
const FOLDERS = [folder('Maths', null), folder('Algebra', 'Maths'), folder('Physics', null)];

describe('the Move menu', () => {
  const on = () => ({
    onWorkspace: vi.fn(),
    onFolder: vi.fn(),
    onNewWorkspace: vi.fn(),
    onNewFolder: vi.fn(),
  });
  const counts = {
    workspaces: new Map([['matro', 21]]),
    folders: new Map([['Maths', 12]]),
  };
  const build = (workspaceId: string | null, folderId: string | null, handlers = on()) =>
    moveMenu(
      'Shopping',
      moveTree([main, matro, lab], FOLDERS, { workspaceId, folderId }),
      counts,
      handlers,
    );

  it('lists every workspace with its folders nested, then a new workspace and a new folder', () => {
    const menu = build('main', null);
    expect(menu[0]).toEqual({ kind: 'head', text: 'Move “Shopping” to' });
    expect(labels(menu)).toEqual([
      'Main',
      'Matro release',
      'Maths',
      'Algebra',
      'Physics',
      'Home lab',
      'New workspace…',
      'New folder…',
    ]);
    expect(items(menu).map((m) => m.level)).toEqual([
      undefined,
      undefined,
      1,
      2,
      1,
      undefined,
      undefined,
      undefined,
    ]);
    expect(menu[menu.length - 3]).toEqual({ kind: 'separator' });
  });
  it('dims the place the item is in: a workspace top, or the folder', () => {
    expect(
      items(build('main', null))
        .filter((m) => m.current)
        .map((m) => m.label),
    ).toEqual(['Main']);
    expect(
      items(build('matro', 'Algebra'))
        .filter((m) => m.current)
        .map((m) => m.label),
    ).toEqual(['Algebra']);
  });
  it('shows what is in each place', () => {
    const found = items(build('main', null));
    expect(found.find((m) => m.label === 'Matro release')?.count).toBe(21);
    expect(found.find((m) => m.label === 'Maths')?.count).toBe(12);
    expect(found.find((m) => m.label === 'Physics')?.count).toBe(0);
  });
  it('moves to what was picked; new ones ask for a name', () => {
    const handlers = on();
    const found = items(build('main', null, handlers));
    const at = (label: string) => found.find((m) => m.label === label);
    at('Home lab')?.onSelect();
    expect(handlers.onWorkspace).toHaveBeenCalledWith(lab);
    at('Algebra')?.onSelect();
    expect(handlers.onFolder).toHaveBeenCalledWith(FOLDERS[1], matro);
    at('New workspace…')?.onSelect();
    at('New folder…')?.onSelect();
    expect(handlers.onNewWorkspace).toHaveBeenCalledOnce();
    expect(handlers.onNewFolder).toHaveBeenCalledOnce();
  });
});
