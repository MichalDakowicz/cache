import { describe, expect, it } from 'vitest';
import { createPromote } from '../src/noteWork/promote';
import type { Note } from '../src/notes/types';
import type { LocalWrites } from '../src/sync/localWrites';
import type { ViewRow } from '../src/sync/types';

const note = { id: 'n1', aiExcluded: false } as unknown as Note;

function world(opts: { failTrash?: boolean; noteRow?: Record<string, unknown> | null } = {}) {
  const rows = new Map<string, Record<string, unknown>>();
  if (opts.noteRow !== null)
    rows.set('notes:n1', { id: 'n1', body: 'Plan\nstep', ...opts.noteRow });
  const removed: string[] = [];
  const writes: LocalWrites = {
    readRow: async (table, id) => (rows.get(`${table}:${id}`) ?? null) as ViewRow | null,
    createRow: async (table, patch) => {
      const row = { id: 'd1', ...patch };
      rows.set(`${table}:d1`, row);
      return row as unknown as ViewRow;
    },
    updateRow: async (table, id, patch) => {
      if (opts.failTrash && patch.trashed_at) throw new Error('disk');
      rows.set(`${table}:${id}`, { ...rows.get(`${table}:${id}`), ...patch });
    },
    removeRow: async (table, id) => {
      rows.delete(`${table}:${id}`);
      removed.push(table);
    },
  };
  return { rows, removed, promote: createPromote(writes) };
}

describe('createPromote', () => {
  it('makes a doc with a heading from the first line and trashes the note', async () => {
    const w = world();
    const result = await w.promote(note, undefined);
    expect(result).toMatchObject({ docId: 'd1', noteTrashed: true });
    expect(w.rows.get('docs:d1')).toMatchObject({
      body: '# Plan\nstep',
      from_note_id: 'n1',
      ai_excluded: false,
    });
    expect(w.rows.get('notes:n1')?.trashed_at).toEqual(expect.any(String));
  });

  it('uses the open note text when it has edits that are not saved yet', async () => {
    const w = world();
    await w.promote(note, 'Typed\nmore');
    expect(w.rows.get('docs:d1')?.body).toBe('# Typed\nmore');
  });

  it('puts the doc in the folder of its note, and at the workspace top for a loose one', async () => {
    const w = world({ noteRow: { workspace_id: 'w1', folder_id: 'f1' } });
    await w.promote(note, undefined);
    expect(w.rows.get('docs:d1')).toMatchObject({ workspace_id: 'w1', folder_id: 'f1' });
    const loose = world({ noteRow: { workspace_id: 'w1' } });
    await loose.promote(note, undefined);
    expect(loose.rows.get('docs:d1')).not.toHaveProperty('folder_id');
  });

  it('puts the doc in the workspace of its note, and leaves it to the server for an old row', async () => {
    const w = world({ noteRow: { workspace_id: 'w1' } });
    await w.promote(note, undefined);
    expect(w.rows.get('docs:d1')).toMatchObject({ workspace_id: 'w1' });
    const old = world();
    await old.promote(note, undefined);
    expect(old.rows.get('docs:d1')).not.toHaveProperty('workspace_id');
  });

  it('keeps AI exclusion from the row or the note', async () => {
    const w = world({ noteRow: { ai_excluded: true } });
    await w.promote(note, undefined);
    expect(w.rows.get('docs:d1')?.ai_excluded).toBe(true);
    const x = world();
    await x.promote({ ...note, aiExcluded: true }, undefined);
    expect(x.rows.get('docs:d1')?.ai_excluded).toBe(true);
  });

  it('throws when the note is gone', async () => {
    await expect(world({ noteRow: null }).promote(note, undefined)).rejects.toThrow(
      'That note no longer exists',
    );
  });

  it('reports a note that could not be trashed and leaves both', async () => {
    const w = world({ failTrash: true });
    const result = await w.promote(note, undefined);
    expect(result.noteTrashed).toBe(false);
    expect(w.rows.has('docs:d1')).toBe(true);
    expect(w.rows.get('notes:n1')?.trashed_at).toBeUndefined();
  });

  it('undo gives back the original text, restores the note and removes the doc', async () => {
    const w = world();
    const { undo } = await w.promote(note, 'Typed\nmore');
    await undo();
    expect(w.rows.get('notes:n1')).toMatchObject({ body: 'Typed\nmore', trashed_at: null });
    expect(w.rows.has('docs:d1')).toBe(false);
  });

  it('undo keeps what was written in the doc since', async () => {
    const w = world();
    const { undo } = await w.promote(note, undefined);
    w.rows.set('docs:d1', { ...w.rows.get('docs:d1'), body: '# Plan\nstep\nmore' });
    await undo();
    expect(w.rows.get('notes:n1')?.body).toBe('# Plan\nstep\nmore');
  });

  it('undo with the doc already gone only restores the note', async () => {
    const w = world();
    const { undo } = await w.promote(note, undefined);
    w.rows.delete('docs:d1');
    await undo();
    expect(w.rows.get('notes:n1')?.trashed_at).toBeNull();
    expect(w.removed).toEqual([]);
  });
});
