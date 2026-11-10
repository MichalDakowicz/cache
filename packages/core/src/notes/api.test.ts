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

describe('updateNote order', () => {
  it('writes the row before it touches the tags, and fails with the status when the row is gone', async () => {
    const order: string[] = [];
    const done = (data: unknown, error: unknown = null, status = 200) =>
      Promise.resolve({ data, error, status });
    const chain = (result: () => Promise<unknown>) => {
      const c: Record<string, unknown> = {};
      for (const m of ['eq', 'select', 'in']) c[m] = () => c;
      c['single'] = result;
      c['maybeSingle'] = result;
      c['then'] = (ok: (v: unknown) => unknown) => result().then(ok);
      return c;
    };
    client = {
      from: (t: string) => ({
        update: () => (order.push('row'), chain(() => done(ROW))),
        select: () => (order.push(t), chain(() => done(t === 'notes' ? ROW : []))),
      }),
    } as unknown as SupabaseClient;
    await updateNote('n1', { body: 'Hi #a' });
    expect(order[0]).toBe('row');
    expect(order).toContain('note_tags');

    client = {
      from: () => ({
        update: () => chain(() => done(null, { message: 'no row', code: 'PGRST116' }, 406)),
      }),
    } as unknown as SupabaseClient;
    await expect(updateNote('n1', { body: 'x' })).rejects.toMatchObject({ status: 406 });
  });
});
