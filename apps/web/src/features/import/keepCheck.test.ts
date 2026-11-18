import { describe, expect, it, vi } from 'vitest';
import type { ImportNote } from '@cache/core';
import { checkKeepRows, markAgainstCopy } from './keepCheck';

const note = (body: string) => ({ body, line: body }) as ImportNote;
const engine = (pulled: boolean, pullsTo: boolean, bodies: string[]) => {
  let now = pulled;
  const pull = vi.fn(async () => {
    now = pullsTo;
  });
  return {
    pull,
    status: () => ({ pulledOnce: now }) as never,
    rows: async () => bodies.map((body) => ({ body })) as never,
  };
};

describe('checkKeepRows', () => {
  it('marks against the copy when it has been pulled, without pulling again', async () => {
    const e = engine(true, true, ['a']);
    const rows = await checkKeepRows(e, [note('a'), note('b')]);
    expect(rows?.map((r) => r.duplicate)).toEqual([true, false]);
    expect(e.pull).not.toHaveBeenCalled();
  });

  it('pulls once first when the copy never was, then marks', async () => {
    const e = engine(false, true, ['a']);
    const rows = await checkKeepRows(e, [note('a')]);
    expect(e.pull).toHaveBeenCalledTimes(1);
    expect(rows?.map((r) => r.duplicate)).toEqual([true]);
  });

  it('gives up when the copy still has not been pulled (offline)', async () => {
    const e = engine(false, false, []);
    expect(await checkKeepRows(e, [note('a')])).toBeNull();
    expect(e.pull).toHaveBeenCalledTimes(1);
  });
});

describe('markAgainstCopy', () => {
  it('sees notes that arrived after the sheet was opened', async () => {
    const notes = [note('a'), note('b')];
    expect((await markAgainstCopy(engine(true, true, []), notes)).map((r) => r.duplicate)).toEqual([
      false,
      false,
    ]);
    expect(
      (await markAgainstCopy(engine(true, true, ['b']), notes)).map((r) => r.duplicate),
    ).toEqual([false, true]);
  });
});
