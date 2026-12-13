import { describe, expect, it } from 'vitest';
import type { Note } from '../notes/types';
import { wikiTarget } from './links';
import type { Doc } from './types';

const note = (id: string, title: string, more: Partial<Note> = {}): Note => ({
  id,
  title,
  body: '',
  checklist: [],
  tags: [],
  pinned: false,
  tint: null,
  aiExcluded: false,
  workspaceId: 'main',
  archivedAt: null,
  trashedAt: null,
  remindAt: null,
  updatedAt: '2026-01-01T00:00:00Z',
  createdAt: '2026-01-01T00:00:00Z',
  ...more,
});
const doc = (id: string, title: string, more: Partial<Doc> = {}): Doc => ({
  id,
  title,
  body: '',
  tags: [],
  fromNoteId: null,
  aiExcluded: false,
  workspaceId: 'main',
  trashedAt: null,
  updatedAt: '2026-01-01T00:00:00Z',
  createdAt: '2026-01-01T00:00:00Z',
  ...more,
});

describe('wikiTarget', () => {
  it('opens the note before a doc of the same name, any case', () => {
    expect(wikiTarget('NAS', 'd0', [note('n1', 'nas')], [doc('d1', 'NAS')])).toMatchObject({
      kind: 'note',
      id: 'n1',
    });
  });
  it('falls back to a doc, never the doc itself', () => {
    expect(wikiTarget('NAS', 'd0', [], [doc('d1', 'NAS')])).toMatchObject({ kind: 'doc', id: 'd1' });
    expect(wikiTarget('NAS', 'd1', [], [doc('d1', 'NAS')])).toBeNull();
  });
  it('leaves out trashed and archived targets', () => {
    const trashed = note('n', 'y', { trashedAt: '2026-02-01T00:00:00Z' });
    const archived = note('a', 'y', { archivedAt: '2026-02-01T00:00:00Z' });
    expect(wikiTarget('y', 'd0', [trashed, archived], [])).toBeNull();
    expect(wikiTarget('y', 'd0', [], [doc('d', 'y', { trashedAt: '2026-02-01T00:00:00Z' })])).toBeNull();
  });
  it('a duplicate title in another workspace counts like any other: pinned, then newest', () => {
    const here = note('here', 'Plan', { workspaceId: 'main' });
    const there = note('there', 'Plan', { workspaceId: 'work', updatedAt: '2026-03-01T00:00:00Z' });
    expect(wikiTarget('Plan', 'd0', [here, there], [])).toMatchObject({ id: 'there' });
    const pinned = { ...here, pinned: true };
    expect(wikiTarget('Plan', 'd0', [pinned, there], [])).toMatchObject({ id: 'here' });
    const a = doc('a', 'Spec', { workspaceId: 'main' });
    const b = doc('b', 'Spec', { workspaceId: 'work', updatedAt: '2026-03-01T00:00:00Z' });
    expect(wikiTarget('Spec', 'd0', [], [a, b])).toMatchObject({ id: 'b' });
  });
});
