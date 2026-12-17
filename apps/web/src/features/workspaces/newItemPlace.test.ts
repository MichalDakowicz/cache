import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Folder, Workspace } from '@cache/core';
import { publishFolders, resetFolderSnapshot } from '../folders/folderSnapshot';
import { newItemPlace } from './newItemPlace';
import { publishWorkspaces } from './workspaceSnapshot';
import { rememberFolder, rememberWorkspace } from './workspaceMemory';

const ws = (id: string, isMain = false, deletedAt: string | null = null): Workspace => ({
  id,
  name: id,
  isMain,
  position: 0,
  deletedAt,
  deletedContents: null,
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
});

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  publishWorkspaces({ all: [], live: [] });
  resetFolderSnapshot();
});

describe('newItemPlace', () => {
  // first: the device remembers what it was told for the rest of the run
  it('adds nothing when nothing is known: the server then uses Main', () => {
    expect(newItemPlace()).toEqual({});
  });
  it('is the workspace being shown, read in the same tick', () => {
    const list = [ws('main', true), ws('matro')];
    publishWorkspaces({ all: list, live: list });
    rememberWorkspace('matro');
    const place = newItemPlace();
    rememberWorkspace('main');
    expect(place).toEqual({ workspace_id: 'matro' });
  });
  it('is Main when the remembered workspace was deleted', () => {
    const list = [ws('main', true), ws('matro', false, '2026-02-01')];
    publishWorkspaces({ all: list, live: [list[0]!] });
    rememberWorkspace('matro');
    expect(newItemPlace()).toEqual({ workspace_id: 'main' });
  });
  it('is the remembered one before the workspaces are on this device, never silently Main', () => {
    rememberWorkspace('matro');
    expect(newItemPlace()).toEqual({ workspace_id: 'matro' });
  });

  describe('in a folder', () => {
    const fo = (id: string, parentId: string | null, deletedAt: string | null = null): Folder => ({
      id,
      workspaceId: 'matro',
      parentId,
      name: id,
      deletedAt,
      deletedContents: null,
      createdAt: 'c',
      updatedAt: 'u',
    });
    const list = [ws('main', true), ws('matro')];
    beforeEach(() => {
      publishWorkspaces({ all: list, live: list });
      rememberWorkspace('matro');
    });
    it('lands in the open folder of the workspace', () => {
      publishFolders([fo('Maths', null)]);
      rememberFolder('Maths');
      expect(newItemPlace()).toEqual({ workspace_id: 'matro', folder_id: 'Maths' });
    });
    it('lands in the folder above one that was deleted, else at the top', () => {
      publishFolders([fo('Maths', null), fo('Algebra', 'Maths', 'x')]);
      rememberFolder('Algebra');
      expect(newItemPlace()).toEqual({ workspace_id: 'matro', folder_id: 'Maths' });
      publishFolders([fo('Maths', null, 'x'), fo('Algebra', 'Maths', 'x')]);
      expect(newItemPlace()).toEqual({ workspace_id: 'matro' });
    });
    it('has no folder after a switch of workspace', () => {
      publishFolders([fo('Maths', null)]);
      rememberFolder('Maths');
      rememberWorkspace('main');
      expect(newItemPlace()).toEqual({ workspace_id: 'main' });
    });
  });
});
