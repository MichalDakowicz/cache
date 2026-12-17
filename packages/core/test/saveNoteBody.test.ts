import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSaveNoteBody } from '../src/noteWork/saveNoteBody';

const row = {
  current: { body: 'old', base: { updatedAt: 't1', body: 'old' } } as {
    body: string;
    base: { updatedAt: string; body: string } | null;
  } | null,
};
const updateRow = vi.fn<(...args: unknown[]) => Promise<void>>(async () => undefined);
const saveNoteBody = createSaveNoteBody({
  readRow: (async () => row.current) as never,
  updateRow: updateRow as never,
});

beforeEach(() => updateRow.mockClear());

describe('saveNoteBody', () => {
  it('saves on the base the editor was given', async () => {
    const given = { updatedAt: 't0', body: 'older' };
    await saveNoteBody('n1', 'new', given);
    expect(updateRow).toHaveBeenCalledWith('notes', 'n1', { body: 'new' }, given);
  });

  it('a card with no editor builds on the row as it is now', async () => {
    await saveNoteBody('n1', 'new');
    expect(updateRow).toHaveBeenCalledWith('notes', 'n1', { body: 'new' }, row.current?.base);
  });

  it('an editor on a row with no base sends none, not the row base', async () => {
    await saveNoteBody('n1', 'new', null);
    expect(updateRow).toHaveBeenCalledWith('notes', 'n1', { body: 'new' }, null);
  });

  it('a late edit is applied to the row as it is now, on its version', async () => {
    row.current = {
      body: 'typed since\nline',
      base: { updatedAt: 't2', body: 'typed since\nline' },
    };
    await saveNoteBody('n1', (now) => `${now}\nadded`, { updatedAt: 't0', body: 'stale' });
    expect(updateRow).toHaveBeenCalledWith(
      'notes',
      'n1',
      { body: 'typed since\nline\nadded' },
      row.current.base,
    );
  });

  it('a late edit writes nothing to a row that is gone or would not change', async () => {
    const was = row.current;
    row.current = null;
    await saveNoteBody('n1', (now) => `${now}!`);
    row.current = was;
    await saveNoteBody('n1', (now) => now);
    expect(updateRow).not.toHaveBeenCalled();
  });

  it('runs saves in order and lets the next one go after a failure', async () => {
    const order: string[] = [];
    updateRow.mockImplementationOnce(async () => {
      await new Promise((r) => setTimeout(r, 5));
      order.push('first');
      throw new Error('disk');
    });
    updateRow.mockImplementationOnce(async () => void order.push('second'));
    const first = saveNoteBody('n1', 'a');
    const second = saveNoteBody('n1', 'b');
    await expect(first).rejects.toThrow('disk');
    await second;
    expect(order).toEqual(['first', 'second']);
  });
});
