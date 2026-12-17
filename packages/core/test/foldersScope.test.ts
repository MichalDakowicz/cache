import { describe, expect, it } from 'vitest';
import { parseFolder, resolvePlace } from '../src/folders';
import {
  createWorkspaceMemory,
  effectiveScope,
  folderParam,
  parseScope,
  scopePlace,
  workspaceParam,
  parseWorkspace,
} from '../src/workspaces';

const space = (id: string, main = false) =>
  parseWorkspace({ id, name: id, is_main: main, position: main ? 0 : 1, updated_at: 'u' });
const folder = (id: string, over: Record<string, unknown> = {}) =>
  parseFolder({ id, workspace_id: 'school', name: id, created_at: '', updated_at: 'u', ...over });

describe('the scope choice with folders', () => {
  it('reads old stored values as before and the new one', () => {
    expect(parseScope('this')).toBe('this');
    expect(parseScope('all')).toBe('all');
    expect(parseScope('folder')).toBe('folder');
    expect(parseScope('workspace')).toBe('this');
    expect(parseScope(null)).toBe('this');
  });

  it('needs an open folder for "this folder", on any number of workspaces', () => {
    expect(effectiveScope('folder', 2, 'f1')).toBe('folder');
    expect(effectiveScope('folder', 1, 'f1')).toBe('folder');
    expect(effectiveScope('folder', 2, null)).toBe('this');
    expect(effectiveScope('folder', 2)).toBe('this');
  });

  it('keeps the old rules for the other two', () => {
    expect(effectiveScope('all', 1, 'f1')).toBe('this');
    expect(effectiveScope('all', 3, 'f1')).toBe('all');
    expect(effectiveScope('this', 3, 'f1')).toBe('this');
  });

  it('sends the folder only for "this folder"', () => {
    expect(folderParam('folder', 'f1')).toBe('f1');
    expect(folderParam('this', 'f1')).toBeNull();
    expect(folderParam('all', 'f1')).toBeNull();
    expect(workspaceParam('folder', 'school')).toBe('school');
  });
});

describe('the place a search or question carries', () => {
  const spaces = [space('main', true), space('school')];
  const folders = [folder('f1')];
  const here = { workspace: 'school', folder: 'f1' };

  it('is the folder inside its workspace, the workspace, or nothing', () => {
    expect(scopePlace('folder', here, spaces, folders, true)).toEqual({
      workspace: 'school',
      folder: 'f1',
    });
    expect(scopePlace('this', here, spaces, folders, true)).toEqual({
      workspace: 'school',
      folder: null,
    });
    expect(scopePlace('all', here, spaces, folders, true)).toEqual({
      workspace: null,
      folder: null,
    });
  });

  it('narrows to the workspace when the folder is gone or deleted', () => {
    expect(
      scopePlace('folder', { workspace: 'school', folder: 'zz' }, spaces, folders, true),
    ).toEqual({
      workspace: 'school',
      folder: null,
    });
    const dead = [folder('f1', { deleted_at: 'd' })];
    expect(scopePlace('folder', here, spaces, dead, true)?.folder).toBeNull();
  });

  it('waits while the folder is not on this device yet, instead of asking wider', () => {
    expect(scopePlace('folder', here, spaces, [], false)).toBeUndefined();
    expect(scopePlace('folder', here, spaces, [], true)?.folder).toBeNull();
    expect(scopePlace('this', here, spaces, [], false)).toEqual({
      workspace: 'school',
      folder: null,
    });
  });

  it('agrees with the remembered place', () => {
    expect(resolvePlace('school', 'f1', spaces, folders)).toEqual(here);
  });
});

describe('the remembered folder', () => {
  const make = () => {
    const store = new Map<string, string>();
    const memory = createWorkspaceMemory(() => ({
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => void store.set(k, v),
      removeItem: (k) => void store.delete(k),
    }));
    return { store, memory };
  };

  it('is written with its workspace and read back', () => {
    const { store, memory } = make();
    memory.remember('school', 'f1');
    expect(store.get('cache-folder')).toBe('f1');
    expect(memory.folder()).toBe('f1');
  });

  it('goes back to the top when another workspace is shown', () => {
    const { store, memory } = make();
    memory.remember('school', 'f1');
    memory.remember('main');
    expect(memory.folder()).toBeNull();
    expect(store.has('cache-folder')).toBe(false);
  });

  it('opens and leaves a folder, and tells listeners when it is left', () => {
    const { memory } = make();
    let told = 0;
    memory.subscribe(() => told++);
    memory.rememberFolder('f2');
    expect(memory.folder()).toBe('f2');
    memory.rememberFolder(null);
    expect(memory.folder()).toBeNull();
    expect(told).toBe(2);
  });

  it('is forgotten with the rest on reset', () => {
    const { store, memory } = make();
    memory.remember('school', 'f1');
    memory.reset();
    expect(memory.folder()).toBeNull();
    expect(store.size).toBe(0);
  });
});
