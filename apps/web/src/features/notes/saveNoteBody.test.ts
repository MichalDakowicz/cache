import { beforeEach, describe, expect, it, vi } from 'vitest';

const row = vi.hoisted(() => ({
  current: { body: 'old', base: { updatedAt: 't1', body: 'old' } } as {
    body: string;
    base: { updatedAt: string; body: string } | null;
  } | null,
}));
const updateRow = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock('../sync/writes', () => ({ readRow: async () => row.current, updateRow }));

import { saveNoteBody } from './saveNoteBody';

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
});
