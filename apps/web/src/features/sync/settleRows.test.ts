import { describe, expect, it } from 'vitest';
import type { Workspace } from '@cache/core';
import { settleRows } from './settleRows';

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
const row = (id: string, workspace_id: string, trashed_at: string | null = null) => ({
  id,
  workspace_id,
  trashed_at,
});

describe('settleRows', () => {
  it('leaves rows alone while no workspace is deleted', () => {
    const rows = [row('a', 'x')];
    expect(settleRows(rows, [main, ws('x')])).toBe(rows);
  });

  it('puts the items of a workspace deleted with "move" in Main', () => {
    const gone = ws('x', { deletedAt: '2026-02-01', deletedContents: 'move' });
    expect(settleRows([row('a', 'x')], [main, gone])).toEqual([row('a', 'main')]);
  });

  it('puts the items of a workspace deleted with "trash" in the trash, still named after it', () => {
    const gone = ws('x', { deletedAt: '2026-02-01', deletedContents: 'trash' });
    expect(settleRows([row('a', 'x')], [main, gone])).toEqual([row('a', 'x', '2026-02-01')]);
  });

  it('leaves what was already in the trash where it was when its workspace moved away', () => {
    const gone = ws('x', { deletedAt: '2026-02-01', deletedContents: 'move' });
    expect(settleRows([row('a', 'x', '2026-01-05')], [main, gone])).toEqual([
      row('a', 'x', '2026-01-05'),
    ]);
  });
});
