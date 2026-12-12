import { describe, expect, it } from 'vitest';
import type { Workspace } from '@cache/core';
import { countsOf, inWorkspace, placeOfNew, resolveCurrent } from './workspaceView';

const ws = (id: string, extra: Partial<Workspace> = {}): Workspace => ({
  id,
  name: id,
  isMain: false,
  position: 0,
  deletedAt: null,
  deletedContents: null,
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
  ...extra,
});
const main = ws('main', { isMain: true });
const matro = ws('matro');
const item = (id: string, workspaceId?: string | null) => ({ id, workspaceId });

describe('resolveCurrent', () => {
  it('keeps the remembered workspace while it is alive', () => {
    expect(resolveCurrent('matro', [main, matro])).toBe('matro');
  });
  it('falls back to Main when nothing is remembered', () => {
    expect(resolveCurrent(null, [main, matro])).toBe('main');
  });
  it('falls back to Main when the remembered one is deleted or unknown', () => {
    const gone = ws('matro', { deletedAt: '2026-02-01' });
    expect(resolveCurrent('matro', [main, gone])).toBe('main');
    expect(resolveCurrent('nope', [main])).toBe('main');
  });
  it('is null while Main is not on this device yet', () => {
    expect(resolveCurrent('matro', [])).toBeNull();
    expect(resolveCurrent(null, [])).toBeNull();
  });
});

describe('inWorkspace', () => {
  const items = [item('a', 'main'), item('b', 'matro'), item('c', null), item('d')];

  it('keeps one workspace; items without one are in Main', () => {
    expect(inWorkspace(items, 'main', [main, matro]).map((i) => i.id)).toEqual(['a', 'c', 'd']);
    expect(inWorkspace(items, 'matro', [main, matro]).map((i) => i.id)).toEqual(['b']);
  });
  it('shows everything while there is no current workspace', () => {
    expect(inWorkspace(items, null, [])).toBe(items);
  });
  it('puts the items of a workspace deleted into Main there', () => {
    const gone = ws('matro', { deletedAt: '2026-02-01', deletedContents: 'move' });
    expect(inWorkspace(items, 'main', [main, gone]).map((i) => i.id)).toEqual(['a', 'b', 'c', 'd']);
  });
  it('treats a deleted workspace with no stated contents as a move', () => {
    const gone = ws('matro', { deletedAt: '2026-02-01' });
    expect(inWorkspace(items, 'main', [main, gone]).map((i) => i.id)).toContain('b');
  });
  it('drops the items of a workspace deleted with its notes from every workspace', () => {
    const gone = ws('matro', { deletedAt: '2026-02-01', deletedContents: 'trash' });
    expect(inWorkspace(items, 'main', [main, gone]).map((i) => i.id)).toEqual(['a', 'c', 'd']);
  });
  it('puts an unknown workspace in Main', () => {
    expect(inWorkspace([item('x', 'lost')], 'main', [main]).map((i) => i.id)).toEqual(['x']);
  });
});

describe('countsOf', () => {
  const row = (workspace_id: string | undefined, trashed_at: string | null = null) => ({
    workspace_id,
    trashed_at,
  });

  it('counts per workspace, trashed ones left out, rows without a workspace in Main', () => {
    const counts = countsOf(
      [row('main'), row(undefined), row('matro'), row('matro', '2026-03-01')],
      [main, matro],
    );
    expect(counts.get('main')).toBe(2);
    expect(counts.get('matro')).toBe(1);
  });
  it('counts a workspace that was deleted "move" under Main and "trash" under none', () => {
    const moved = ws('matro', { deletedAt: '2026-02-01', deletedContents: 'move' });
    expect(countsOf([row('matro')], [main, moved]).get('main')).toBe(1);
    const trashed = ws('matro', { deletedAt: '2026-02-01', deletedContents: 'trash' });
    expect(countsOf([row('matro')], [main, trashed]).size).toBe(0);
  });
});

describe('placeOfNew', () => {
  it('names the workspace for a new item', () => {
    expect(placeOfNew('matro')).toEqual({ workspace_id: 'matro' });
  });
  it('adds nothing while Main is not known, so the server uses Main', () => {
    expect(placeOfNew(null)).toEqual({});
  });
});
