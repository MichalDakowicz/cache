import { describe, expect, it, vi } from 'vitest';
import { aboutIsKeptOut } from '../../../supabase/functions/ai/keptOut';

const found = (data: unknown, error: { code?: string } | null = null) =>
  vi.fn(async () => ({ data, error }));

describe('aboutIsKeptOut', () => {
  it('is true only for a note or doc by id that the lookup finds kept out', async () => {
    const find = found({ id: 'd' });
    expect(await aboutIsKeptOut({ kind: 'doc', id: 'd' }, find, Error as never)).toBe(true);
    expect(find).toHaveBeenCalledWith('docs', 'd');
    expect(await aboutIsKeptOut({ kind: 'note', id: 'n' }, found(null), Error as never)).toBe(
      false,
    );
    expect(find).toHaveBeenCalledTimes(1);
  });

  it('never looks anything up for selected text or no context', async () => {
    const find = found({ id: 'x' });
    expect(await aboutIsKeptOut({ text: 'sel' }, find, Error as never)).toBe(false);
    expect(await aboutIsKeptOut(null, find, Error as never)).toBe(false);
    expect(find).not.toHaveBeenCalled();
  });

  it('turns a database error into the caller error, carrying only its code', async () => {
    const fail = (code: string | null) => new Error(`db ${code}`);
    await expect(
      aboutIsKeptOut({ kind: 'doc', id: 'd' }, found(null, { code: '42501' }), fail),
    ).rejects.toThrow('db 42501');
  });
});
