import { describe, expect, it } from 'vitest';
import {
  effectiveScope,
  parseScope,
  scopeTarget,
  workspaceParam,
  type Workspace,
} from '../src/workspaces';

describe('parseScope', () => {
  it('reads "all" and treats anything else as this workspace', () => {
    expect(parseScope('all')).toBe('all');
    expect(parseScope('this')).toBe('this');
    expect(parseScope('every')).toBe('this');
    expect(parseScope(null)).toBe('this');
  });
});

describe('effectiveScope', () => {
  it('keeps the remembered choice while there is more than one workspace', () => {
    expect(effectiveScope('all', 2)).toBe('all');
    expect(effectiveScope('this', 3)).toBe('this');
  });
  it('is always this workspace while only Main exists, whatever was remembered', () => {
    expect(effectiveScope('all', 1)).toBe('this');
  });
  it('keeps the remembered choice before any workspace is on this device', () => {
    expect(effectiveScope('all', 0)).toBe('all');
    expect(effectiveScope('this', 0)).toBe('this');
  });
});

describe('workspaceParam', () => {
  it('names the workspace in view, and nothing for all of them', () => {
    expect(workspaceParam('this', 'matro')).toBe('matro');
    expect(workspaceParam('all', 'matro')).toBeNull();
  });
  it('is null while Main is not known, so nothing is hidden', () => {
    expect(workspaceParam('this', null)).toBeNull();
  });
});

describe('scopeTarget', () => {
  const ws = (id: string, isMain = false): Workspace => ({
    id,
    name: id,
    isMain,
    position: 0,
    deletedAt: null,
    deletedContents: null,
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  });
  const spaces = [ws('main', true), ws('matro')];

  it('is the remembered workspace, even before the workspaces are on this device', () => {
    expect(scopeTarget('this', 'matro', [], false)).toBe('matro');
    expect(scopeTarget('this', 'matro', spaces, true)).toBe('matro');
  });
  it('is Main when nothing is remembered or the remembered one is gone', () => {
    expect(scopeTarget('this', null, spaces, true)).toBe('main');
    expect(scopeTarget('this', 'lost', spaces, true)).toBe('main');
  });
  it('waits (undefined) while "this workspace" is not known yet, never an unscoped request', () => {
    expect(scopeTarget('this', null, [], false)).toBeUndefined();
  });
  it('is null once the first pull is over and the server has no workspaces at all', () => {
    expect(scopeTarget('this', null, [], true)).toBeNull();
  });
  it('is null for All, whatever else is known', () => {
    expect(scopeTarget('all', 'matro', spaces, true)).toBeNull();
    expect(scopeTarget('all', null, [], false)).toBeNull();
  });
  it('is the one workspace when only Main exists, even if All was remembered', () => {
    expect(scopeTarget('all', null, [ws('main', true)], true)).toBe('main');
  });
});
