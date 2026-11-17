import { beforeEach, describe, expect, it, vi } from 'vitest';

const rows = new Map<string, Record<string, unknown>>();
const updates: { id: string; patch: Record<string, unknown>; base: unknown }[] = [];
let failNext = false;

vi.mock('../sync/writes', () => ({
  readRow: async (_table: string, id: string) => rows.get(id) ?? null,
  updateRow: async (_table: string, id: string, patch: Record<string, unknown>, base: unknown) => {
    if (failNext) {
      failNext = false;
      throw new Error('disk');
    }
    updates.push({ id, patch, base });
    rows.set(id, { ...rows.get(id), ...patch });
  },
}));

import { saveNoteBody } from './saveNoteBody';

beforeEach(() => {
  rows.clear();
  updates.length = 0;
  failNext = false;
});

describe('saveNoteBody', () => {
  it('writes the text with the base the editor was given', async () => {
    rows.set('n1', { body: 'old', base: { updatedAt: 'row', body: 'old' } });
    const base = { updatedAt: 'editor', body: 'older' };
    await saveNoteBody('n1', 'new', base);
    expect(updates[0]).toEqual({ id: 'n1', patch: { body: 'new' }, base });
  });

  it('builds on the row as it is when no editor gave a base', async () => {
    const base = { updatedAt: 'row', body: 'old' };
    rows.set('n1', { body: 'old', base });
    await saveNoteBody('n1', 'new');
    expect(updates[0]?.base).toBe(base);
  });

  it('saves one text at a time, in order', async () => {
    rows.set('n1', { body: '' });
    await Promise.all([
      saveNoteBody('n1', 'a'),
      saveNoteBody('n1', 'ab'),
      saveNoteBody('n1', 'abc'),
    ]);
    expect(updates.map((u) => u.patch.body)).toEqual(['a', 'ab', 'abc']);
  });

  it('lets a failure reach the caller and does not stop the next save', async () => {
    rows.set('n1', { body: '' });
    failNext = true;
    await expect(saveNoteBody('n1', 'lost')).rejects.toThrow('disk');
    await saveNoteBody('n1', 'next');
    expect(updates.map((u) => u.patch.body)).toEqual(['next']);
  });

  it('clears the reminder when the remind line is taken out', async () => {
    rows.set('n1', { body: 'Title\nremind me tomorrow at 9' });
    await saveNoteBody('n1', 'Title');
    expect(updates[0]?.patch).toEqual({ body: 'Title', remind_at: null });
  });

  it('leaves the reminder alone on an ordinary save', async () => {
    rows.set('n1', { body: 'Title\nwords' });
    await saveNoteBody('n1', 'Title\nmore words');
    expect(updates[0]?.patch).toEqual({ body: 'Title\nmore words' });
  });
});
