import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let client: SupabaseClient;
vi.mock('../auth', () => ({ getClient: () => client }));

import { createNote, updateNote } from './api';

const ROW = {
  id: 'n1',
  title: 'Hi',
  body: 'Hi #a',
  pinned: false,
  tint: null,
  remind_at: null,
  archived_at: null,
  trashed_at: null,
  created_at: '2026-11-10T00:00:00Z',
  updated_at: '2026-11-10T00:00:00Z',
  note_tags: [],
};

/** Notes work; every request that touches tags fails the way a dropped connection would. */
function fakeClient(inserts: unknown[], tagsDown: boolean): SupabaseClient {
  const done = (data: unknown, error: { message: string } | null = null) =>
    Promise.resolve({ data, error });
  const notes = {
    insert: (value: unknown) => {
      inserts.push(value);
      const chain = { select: () => chain, single: () => done(ROW) };
      return chain;
    },
    update: () => {
      const chain = { eq: () => chain, select: () => chain, single: () => done(ROW) };
      return chain;
    },
  };
  const tags = {
    select: () => ({ eq: () => done(null, tagsDown ? { message: 'offline' } : null) }),
  };
  return { from: (t: string) => (t === 'notes' ? notes : tags) } as unknown as SupabaseClient;
}

describe('createNote', () => {
  const inserts: unknown[] = [];
  beforeEach(() => {
    inserts.length = 0;
  });

  it('returns the created note even when syncing its tags fails', async () => {
    client = fakeClient(inserts, true);
    const note = await createNote({ body: 'Hi #a' });
    expect(note.id).toBe('n1');
    expect(inserts).toHaveLength(1);
  });
});

describe('updateNote', () => {
  it('still saves the body when syncing tags fails', async () => {
    client = fakeClient([], true);
    const note = await updateNote('n1', { body: 'Hi #a' });
    expect(note.id).toBe('n1');
  });
});
