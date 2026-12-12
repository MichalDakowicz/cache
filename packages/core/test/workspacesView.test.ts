import { describe, expect, it } from 'vitest';
import type { Workspace } from '../src/workspaces';
import {
  countsOf,
  inWorkspace,
  nameOfPlace,
  placeOfNew,
  resolveCurrent,
  restorePatch,
} from '../src/workspaces';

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
  it('hides the items of a workspace this device does not know yet', () => {
    expect(inWorkspace([item('x', 'lost')], 'main', [main])).toEqual([]);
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

describe('restorePatch', () => {
  it('sends only trashed_at when the workspace is alive', () => {
    const { to, back } = restorePatch(item('a', 'matro'), [main, matro]);
    expect(to).toEqual({ trashed_at: null });
    expect(back).not.toHaveProperty('workspace_id');
  });
  it('sends Main on restore and keeps the old workspace on Undo when deleted with its notes', () => {
    const gone = ws('matro', { deletedAt: '2026-02-01', deletedContents: 'trash' });
    const { to, back } = restorePatch(item('a', 'matro'), [main, gone]);
    expect(to).toEqual({ trashed_at: null, workspace_id: 'main' });
    expect(back).toMatchObject({ workspace_id: 'matro' });
    expect(back.trashed_at).toEqual(expect.any(String));
  });
  it('sends Main on both restore and Undo when the workspace was deleted by moving', () => {
    const moved = ws('matro', { deletedAt: '2026-02-01', deletedContents: 'move' });
    const { to, back } = restorePatch(item('a', 'matro'), [main, moved]);
    expect(to).toEqual({ trashed_at: null, workspace_id: 'main' });
    expect(back).toMatchObject({ workspace_id: 'main' });
    expect(back.trashed_at).toEqual(expect.any(String));

    const unspecified = ws('matro', { deletedAt: '2026-02-01', deletedContents: null });
    expect(restorePatch(item('a', 'matro'), [main, unspecified]).back).toMatchObject({
      workspace_id: 'main',
    });
  });
});

describe('nameOfPlace', () => {
  it('names the workspace, even one deleted together with its notes', () => {
    const gone = ws('matro', {
      name: 'Matro release',
      deletedAt: '2026-02-01',
      deletedContents: 'trash',
    });
    expect(nameOfPlace(item('a', 'matro'), [main, gone])).toBe('Matro release');
  });
  it('names Main for an item whose workspace was deleted by moving, or that has none', () => {
    const gone = ws('matro', { deletedAt: '2026-02-01', deletedContents: 'move' });
    expect(nameOfPlace(item('a', 'matro'), [main, gone])).toBe('main');
    expect(nameOfPlace(item('b'), [main, matro])).toBe('main');
  });
});

describe('nameOfPlace for an item trashed before its workspace was deleted by moving', () => {
  const gone = ws('matro', {
    name: 'Matro release',
    deletedAt: '2026-02-01',
    deletedContents: 'move',
  });
  it('keeps naming its original workspace', () => {
    const trashed = { workspaceId: 'matro', trashedAt: '2026-01-15' };
    expect(nameOfPlace(trashed, [main, gone])).toBe('Matro release');
  });
  it('names Main for an item that was not in the trash, since it moved there', () => {
    expect(nameOfPlace({ workspaceId: 'matro', trashedAt: null }, [main, gone])).toBe('main');
  });
});
