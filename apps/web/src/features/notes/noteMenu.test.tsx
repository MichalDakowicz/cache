import type { Note } from '@cache/core';
import { describe, expect, it, vi } from 'vitest';
import type { MenuItem } from '../../ui/menuStore';
import { noteMenu } from './noteMenu';
import type { NoteActions } from './useNoteActions';

const note = (over: Partial<Note> = {}): Note => ({
  id: 'n',
  title: 'T',
  body: 'T',
  checklist: [],
  tags: [],
  pinned: false,
  tint: null,
  aiExcluded: false,
  archivedAt: null,
  trashedAt: null,
  remindAt: null,
  updatedAt: '2026-11-01',
  createdAt: '2026-11-01',
  ...over,
});
const actions = { keepOut: vi.fn() } as unknown as NoteActions;
const labels = (items: MenuItem[]) => items.flatMap((m) => (m.kind === 'item' ? [m.label] : []));
const build = (n: Note, view: 'notes' | 'trash' = 'notes', more = false) =>
  noteMenu(n, { view, actions, open: vi.fn(), remind: vi.fn(), more });

describe('Keep out of AI in the note menu', () => {
  it.each([false, true])('comes right after Copy text (more: %s)', (more) => {
    const out = labels(build(note(), 'notes', more));
    expect(out[out.indexOf('Copy text') + 1]).toBe('Keep out of AI');
  });

  it('reads Let AI read it, with the open eye, when it is on', () => {
    const items = build(note({ aiExcluded: true }));
    const mine = items.find((m) => m.kind === 'item' && m.label === 'Let AI read it');
    expect(mine).toMatchObject({ icon: 'eye' });
    if (mine?.kind === 'item') mine.onSelect();
    expect(actions.keepOut).toHaveBeenCalled();
  });

  it('uses the crossed eye while it is off, and is not in Trash', () => {
    const off = build(note()).find((m) => m.kind === 'item' && m.label === 'Keep out of AI');
    expect(off).toMatchObject({ icon: 'eye-off' });
    expect(labels(build(note(), 'trash'))).not.toContain('Keep out of AI');
  });
});
