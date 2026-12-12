import { describe, expect, it } from 'vitest';
import { canDelete, moveHead, moveTargets, workspaceHead, type Workspace } from '../src/workspaces';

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

describe('workspace menu logic', () => {
  it('heads a workspace by its name, and an unnamed one as Workspace', () => {
    expect(workspaceHead(matro)).toBe('Matro release');
    expect(workspaceHead(ws('x', ''))).toBe('Workspace');
  });
  it('never lets Main be deleted', () => {
    expect(canDelete(main)).toBe(false);
    expect(canDelete(matro)).toBe(true);
  });
  it('lists every workspace but the one the item is in', () => {
    const live = [main, matro, ws('lab', 'Home lab')];
    expect(moveTargets(live, 'matro').map((w) => w.id)).toEqual(['main', 'lab']);
    expect(moveTargets(live, null)).toHaveLength(3);
  });
  it('heads the Move list by the item', () => {
    expect(moveHead('Shopping')).toBe('Move “Shopping” to');
  });
});
