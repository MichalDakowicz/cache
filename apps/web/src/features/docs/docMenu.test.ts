import type { Doc } from '@cache/core';
import { describe, expect, it, vi } from 'vitest';
import type { MenuItem } from '../../ui/menuStore';
import { docMenu } from './docMenu';
import type { DocActions } from './useDocActions';

const doc = (over: Partial<Doc> = {}): Doc => ({
  id: 'd',
  title: 'D',
  body: '# D',
  tags: [],
  fromNoteId: null,
  aiExcluded: false,
  trashedAt: null,
  updatedAt: '2026-11-01',
  createdAt: '2026-11-01',
  ...over,
});
const actions = { keepOut: vi.fn() } as unknown as DocActions;
const labels = (items: MenuItem[]) => items.flatMap((m) => (m.kind === 'item' ? [m.label] : []));

describe('Keep out of AI in the doc menu', () => {
  it('comes right after Copy text and flips with the flag', () => {
    const off = labels(docMenu(doc(), 'notes', actions, vi.fn()));
    expect(off.slice(off.indexOf('Copy text'))).toEqual([
      'Copy text',
      'Keep out of AI',
      'Move to workspace…',
      'Delete',
    ]);
    const on = docMenu(doc({ aiExcluded: true }), 'notes', actions, vi.fn());
    const mine = on.find((m) => m.kind === 'item' && m.label === 'Let AI read it');
    expect(mine).toMatchObject({ icon: 'eye' });
    if (mine?.kind === 'item') mine.onSelect();
    expect(actions.keepOut).toHaveBeenCalled();
  });

  it('is not in Trash', () => {
    expect(labels(docMenu(doc(), 'trash', actions, vi.fn()))).not.toContain('Keep out of AI');
  });
});
