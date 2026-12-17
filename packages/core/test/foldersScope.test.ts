import { describe, expect, it } from 'vitest';
import { folderFilter, folderOfNew, parseFolder, resolvePlace } from '../src/folders';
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
    expect(effectiveScope('all', 1)).toBe('this');
    expect(effectiveScope('all', 3, 'f1')).toBe('all');
    expect(effectiveScope('this', 3, 'f1')).toBe('this');
  });

  it('honours All with only Main once a folder is open, where the control offers it', () => {
    expect(effectiveScope('all', 1, 'f1')).toBe('all');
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

  it('searches every workspace for All with only Main and a folder open', () => {
    const only = [space('main', true)];
    const inFolder = { workspace: 'main', folder: 'f1' };
    const kept = [{ ...folder('f1'), workspaceId: 'main' }];
    expect(scopePlace('all', inFolder, only, kept, true)).toEqual({
      workspace: null,
      folder: null,
    });
    expect(scopePlace('all', { workspace: 'main', folder: null }, only, [], true)).toEqual({
      workspace: 'main',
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

  it('tells once for a workspace and folder, with both already stored', () => {
    const { memory } = make();
    const seen: (string | null)[][] = [];
    memory.subscribe(() => seen.push([memory.workspace(), memory.folder()]));
    memory.remember('school', 'f1');
    expect(seen).toEqual([['school', 'f1']]);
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

const MAIN = space('main', true);
const SCHOOL = space('school');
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
