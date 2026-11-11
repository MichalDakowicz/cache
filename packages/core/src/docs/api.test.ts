import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let db: SupabaseClient;
vi.mock('../auth', () => ({ getClient: () => db }));

import { createDoc, promoteNoteToDoc, updateDoc } from './api';

type Row = Record<string, unknown> & { id: string };

/** Just enough of the query builder: insert, select, update and delete by id, per table. */
function fakeDb(failTags: boolean) {
  const tables: Record<string, Row[]> = { docs: [], notes: [], doc_tags: [], note_tags: [] };
  const stamp = { created_at: 'x', updated_at: 'x', trashed_at: null };
  const done = (data: unknown, message?: string) =>
    Promise.resolve({ data, error: message ? { message } : null });
  let next = 0;
  const client = {
    from: (name: string) => {
      const rows = tables[name]!;
      const tagFail = name === 'doc_tags' && failTags;
      const one = (find: () => Row | undefined) => {
        const chain = {
          select: () => chain,
          single: () => done(find()),
          maybeSingle: () => done(find() ?? null),
          then: (ok: (v: unknown) => unknown) =>
            done(tagFail ? null : []).then(
              tagFail ? () => ok({ data: null, error: { message: 'down' } }) : ok,
            ),
        };
        return chain;
      };
      return {
        insert: (v: Record<string, unknown>) => {
          const row = { ...stamp, pinned: false, tint: null, ...v, id: `${name}-${++next}` };
          rows.push(row);
          return one(() => row);
        },
        select: () => ({ eq: (_: string, id: string) => one(() => rows.find((r) => r.id === id)) }),
        update: (patch: Record<string, unknown>) => ({
          eq: (_: string, id: string) => {
            const row = rows.find((r) => r.id === id);
            if (row) Object.assign(row, patch);
            return one(() => row);
          },
        }),
        delete: () => ({
          eq: (_: string, id: string) => {
            tables[name] = rows.filter((r) => r.id !== id);
            return done(null);
          },
        }),
      };
    },
  };
  return { client: client as unknown as SupabaseClient, tables };
}

describe('createDoc', () => {
  it('returns the doc even when the tag sync fails, so a retry cannot duplicate it', async () => {
    const fake = fakeDb(true);
    db = fake.client;
    const doc = await createDoc({ body: '# Hi #tag' });
    expect(doc.id).toBe('docs-1');
    expect(fake.tables['docs']).toHaveLength(1);
  });
});

describe('promoteNoteToDoc undo', () => {
  let fake: ReturnType<typeof fakeDb>;
  beforeEach(() => {
    fake = fakeDb(false);
    db = fake.client;
    fake.tables['notes']!.push({
      id: 'n1',
      title: 'old',
      body: 'old body',
      pinned: false,
      tint: null,
      remind_at: null,
      archived_at: null,
      trashed_at: null,
      created_at: 'x',
      updated_at: 'x',
    });
  });

  it('gives the note the doc text as it is now, then deletes the doc', async () => {
    const { doc, undo } = await promoteNoteToDoc('n1', 'unsaved edit');
    (fake.tables['docs']!.find((r) => r.id === doc.id) as Row)['body'] = '# unsaved edit\nmore';
    await undo();
    const note = fake.tables['notes']![0]!;
    expect(note['body']).toBe('# unsaved edit\nmore');
    expect(note['trashed_at']).toBeNull();
    expect(fake.tables['docs']).toHaveLength(0);
  });

  it('brings an untouched doc back as the unsaved note text, without the added heading', async () => {
    const { undo } = await promoteNoteToDoc('n1', 'unsaved edit');
    await undo();
    expect(fake.tables['notes']![0]!['body']).toBe('unsaved edit');
  });
});

describe('updateDoc', () => {
  it('saves the text even when the tag sync fails', async () => {
    const fake = fakeDb(true);
    db = fake.client;
    const doc = await createDoc({ body: '# Hi' });
    const saved = await updateDoc(doc.id, { body: '# Hi again #tag' });
    expect(saved.body).toBe('# Hi again #tag');
    expect(fake.tables['docs']![0]!['body']).toBe('# Hi again #tag');
  });
});
