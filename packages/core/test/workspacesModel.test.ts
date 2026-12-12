import { describe, expect, it } from 'vitest';
import {
  contentCount,
  inScope,
  liveWorkspaces,
  mainIdOf,
  nextPosition,
  parseWorkspace,
  restoreTarget,
  scopeFilter,
  settleRow,
  workspaceOf,
} from '../src/workspaces';
import { searchRows } from '../src/search';
import type { ServerRow } from '../src/sync/types';

const ws = (id: string, over: Record<string, unknown> = {}): ServerRow => ({
  id,
  updated_at: 'u',
  name: id,
  is_main: false,
  position: 0,
  deleted_at: null,
  deleted_contents: null,
  created_at: `2026-11-0${id.length}`,
  ...over,
});

const rows = [
  ws('main', { is_main: true, name: '' }),
  ws('b', { position: 2 }),
  ws('a', { position: 1 }),
  ws('gone-move', { deleted_at: 'd1', deleted_contents: 'move' }),
  ws('gone-trash', { deleted_at: 'd2', deleted_contents: 'trash' }),
];
const all = rows.map(parseWorkspace);
const live = liveWorkspaces(rows);

describe('workspace rows', () => {
  it('reads a row, keeping an empty name empty', () => {
    expect(parseWorkspace(rows[0]!)).toMatchObject({ id: 'main', name: '', isMain: true });
    expect(parseWorkspace(ws('x', { deleted_contents: 'nonsense' })).deletedContents).toBeNull();
  });

  it('lists the live ones, Main first, then by position', () => {
    expect(live.map((w) => w.id)).toEqual(['main', 'a', 'b']);
    expect(mainIdOf(live)).toBe('main');
    expect(mainIdOf([])).toBeNull();
    expect(nextPosition(live)).toBe(3);
    expect(nextPosition([])).toBe(1);
  });
});

describe('which workspace an item is in', () => {
  it('uses its own, and Main for a row saved before workspaces or in a deleted one', () => {
    expect(workspaceOf({ workspace_id: 'a' }, live)).toBe('a');
    expect(workspaceOf({}, live)).toBe('main');
    expect(workspaceOf({ workspace_id: 'gone-move' }, all)).toBe('main');
  });

  it('keeps a workspace this device does not know yet: the row is in no known workspace', () => {
    expect(workspaceOf({ workspace_id: 'nowhere' }, all)).toBe('nowhere');
    expect(inScope({ workspace_id: 'nowhere' }, 'main', all)).toBe(false);
    expect(inScope({ workspace_id: 'nowhere' }, null, all)).toBe(true);
    expect(workspaceOf({ workspace_id: 'a' }, [])).toBe('a');
  });

  it('is null for a row without one while Main is not on this device yet', () => {
    expect(workspaceOf({}, [])).toBeNull();
    expect(inScope({}, 'main', [])).toBe(false);
  });

  it('scopes to one workspace, or to all', () => {
    expect(inScope({ workspace_id: 'a' }, null, live)).toBe(true);
    expect(inScope({ workspace_id: 'a' }, 'a', live)).toBe(true);
    expect(inScope({ workspace_id: 'a' }, 'b', live)).toBe(false);
    expect(inScope({}, 'main', live)).toBe(true);
    expect(scopeFilter('b', live)({ workspace_id: 'b' })).toBe(true);
  });

  it('counts what deleting a workspace would touch, not the trash', () => {
    const items = [
      { workspace_id: 'a' },
      { workspace_id: 'a', archived_at: 't' },
      { workspace_id: 'a', trashed_at: 't' },
      { workspace_id: 'b' },
    ];
    expect(contentCount('a', items, live)).toBe(2);
    expect(contentCount('main', [{}], live)).toBe(1);
  });
});

describe('a workspace delete that has not come back yet', () => {
  it('shows moved contents in Main and trashed contents in the trash, still named', () => {
    expect(settleRow({ id: 'n', workspace_id: 'gone-move' }, all)).toMatchObject({
      workspace_id: 'main',
    });
    expect(settleRow({ id: 'n', workspace_id: 'gone-trash' }, all)).toMatchObject({
      workspace_id: 'gone-trash',
      trashed_at: 'd2',
    });
    const earlier = { id: 'n', workspace_id: 'gone-trash', trashed_at: 'earlier' };
    expect(settleRow(earlier, all)).toBe(earlier);
    const binned = { id: 'n', workspace_id: 'gone-move', trashed_at: 'earlier' };
    expect(settleRow(binned, all)).toBe(binned);
    const fine = { id: 'n', workspace_id: 'a' };
    expect(settleRow(fine, all)).toBe(fine);
  });

  it('sends Main along when a row leaves the trash and its workspace is gone', () => {
    expect(restoreTarget({ workspace_id: 'gone-trash' }, all)).toBe('main');
    expect(restoreTarget({ workspace_id: 'gone-move' }, all)).toBe('main');
    expect(restoreTarget({ workspace_id: 'nowhere' }, all)).toBeNull();
    expect(restoreTarget({ workspace_id: 'a' }, all)).toBeNull();
    expect(restoreTarget({ workspace_id: 'gone-trash' }, [])).toBeNull();
  });
});

describe('searching rows on this device in a scope', () => {
  const row = (id: string, workspace_id?: string) => ({
    id,
    title: id,
    body: 'the probe word',
    updated_at: '2026-11-01T00:00:00Z',
    ...(workspace_id ? { workspace_id } : {}),
  });
  const set = { notes: [row('n1', 'a'), row('n2'), row('n3', 'b')], docs: [row('d1', 'a')] };

  it('finds everything without a scope', () => {
    expect(searchRows('probe', set, 10)).toHaveLength(4);
  });

  it('keeps one workspace, rows without a workspace counting as Main', () => {
    const ids = (scope: string) =>
      searchRows('probe', set, 10, scopeFilter(scope, live))
        .map((r) => r.id)
        .sort();
    expect(ids('a')).toEqual(['d1', 'n1']);
    expect(ids('main')).toEqual(['n2']);
    expect(ids('b')).toEqual(['n3']);
  });
});
