import { describe, expect, it, vi } from 'vitest';
import type { Workspace } from '@cache/core';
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

describe('the Move menu', () => {
  const build = (placeId: string | null, pick = vi.fn(), onNew = vi.fn()) =>
    moveMenu('Shopping', [main, matro, lab], placeId, pick, onNew);

  it('is headed by the item and lists the other workspaces, then a new one', () => {
    const menu = build('main');
    expect(menu[0]).toEqual({ kind: 'head', text: 'Move “Shopping” to' });
    expect(labels(menu)).toEqual(['Matro release', 'Home lab', 'New workspace…']);
    expect(menu[menu.length - 2]).toEqual({ kind: 'separator' });
  });
  it('leaves out the workspace the item is already in', () => {
    expect(labels(build('matro'))).toEqual(['Main', 'Home lab', 'New workspace…']);
  });
  it('lists every workspace while the item has no place yet', () => {
    expect(labels(build(null))).toEqual(['Main', 'Matro release', 'Home lab', 'New workspace…']);
  });
  it('moves to the workspace that was picked, and a new one asks for a name', () => {
    const [pick, onNew] = [vi.fn(), vi.fn()];
    const found = items(build('main', pick, onNew));
    found[1]?.onSelect();
    expect(pick).toHaveBeenCalledWith(lab);
    found[2]?.onSelect();
    expect(onNew).toHaveBeenCalledOnce();
  });
});
