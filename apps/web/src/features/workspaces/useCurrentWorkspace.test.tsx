// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Folder, Workspace } from '@cache/core';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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
const spaces = [ws('main', true), ws('school')];
let folders: Folder[] = [];
vi.mock('./useWorkspaces', () => ({
  useWorkspaces: () => ({ all: spaces, live: spaces, settled: true }),
}));
vi.mock('../folders/useFolders', () => ({ useFolders: () => folders }));

import { dismissToast, toast } from '../../lib/toast';
import { useCurrentWorkspace } from './useCurrentWorkspace';
import { rememberFolder, rememberWorkspace, storedFolder } from './workspaceMemory';

const maths = (deletedAt: string | null): Folder => ({
  id: 'Maths',
  workspaceId: 'school',
  parentId: null,
  name: 'Maths',
  deletedAt,
  deletedContents: 'move',
  createdAt: 'c',
  updatedAt: 'u',
});

let root: Root;
let shown: string | null = null;
function Probe() {
  shown = useCurrentWorkspace().folder;
  return null;
}
const render = () => act(() => root.render(createElement(Probe)));

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
  root = createRoot(document.body.appendChild(document.createElement('div')));
  folders = [maths(null)];
  rememberWorkspace('school');
  rememberFolder('Maths');
  render();
});
afterEach(() => {
  act(() => root.unmount());
  dismissToast();
  vi.unstubAllGlobals();
});

describe('a folder that is deleted while open', () => {
  it('shows the parent, and keeps it remembered once nothing can undo it (a delete from sync)', () => {
    folders = [maths('2026-12-17')];
    render();
    expect(shown).toBeNull();
    expect(storedFolder()).toBeNull();
  });
  it('keeps the folder remembered while its Undo toast is up, so Undo returns into it', () => {
    toast('Folder deleted', { undo: () => undefined });
    folders = [maths('2026-12-17')];
    render();
    expect(shown).toBeNull();
    expect(storedFolder()).toBe('Maths');
    folders = [maths(null)];
    render();
    expect(shown).toBe('Maths');
  });
  it('forgets it once the Undo toast has gone', () => {
    toast('Folder deleted', { undo: () => undefined });
    folders = [maths('2026-12-17')];
    render();
    act(() => dismissToast());
    expect(storedFolder()).toBeNull();
  });
});
