import type { SyncEngine } from '../src';
import { describe, expect, it } from 'vitest';
import { readUnsynced, readUnsyncedEdits } from '../src/syncView/unsynced';

const refs = [
  { table: 'notes', id: 'n1' },
  { table: 'docs', id: 'd1' },
] as const;

function engine(over: Partial<Record<'unsyncedRows' | 'row', unknown>> = {}): SyncEngine {
  return {
    unsyncedRows: () => Promise.resolve([...refs]),
    row: (table: string) =>
      Promise.resolve(
        table === 'notes'
          ? { body: 'Groceries\n- [ ] Rice', title: 'Groceries' }
          : { body: '# Plan', title: 'Plan' },
      ),
    ...over,
  } as unknown as SyncEngine;
}

describe('readUnsynced', () => {
  it('names the items as the app does and leaves out a row that is gone', async () => {
    const list = await readUnsynced(
      engine({
        row: (table: string) =>
          Promise.resolve(table === 'notes' ? null : { body: '# Plan', title: 'Plan' }),
      }),
      [...refs],
    );
    expect(list).toEqual([{ table: 'docs', id: 'd1', title: 'Plan' }]);
  });
});

describe('readUnsyncedEdits', () => {
  const never = () => false;

  it('counts items, the same number the list has', async () => {
    const found = await readUnsyncedEdits(() => Promise.resolve(engine()), never);
    expect(found).toMatchObject({ edits: 2 });
    expect(found !== 'none' && found !== 'unknown' && found.items).toHaveLength(2);
  });

  it('is none when everything is on the server', async () => {
    const empty = engine({ unsyncedRows: () => Promise.resolve([]) });
    expect(await readUnsyncedEdits(() => Promise.resolve(empty), never)).toBe('none');
  });

  it('is unknown, never none, when the copy exists but cannot be read', async () => {
    const broken = engine({ unsyncedRows: () => Promise.reject(new Error('idb')) });
    expect(await readUnsyncedEdits(() => Promise.resolve(broken), never)).toBe('unknown');
    expect(await readUnsyncedEdits(() => Promise.reject(new Error('idb')), never)).toBe('unknown');
  });

  it('is none when there is no copy at all: nothing can be lost', async () => {
    expect(
      await readUnsyncedEdits(
        () => Promise.reject(new Error('wiped')),
        () => true,
      ),
    ).toBe('none');
  });

  it('still counts the edits when only the titles cannot be read', async () => {
    const found = await readUnsyncedEdits(
      () => Promise.resolve(engine({ row: () => Promise.reject(new Error('idb')) })),
      never,
    );
    expect(found).toEqual({ edits: 2, items: [] });
  });
});
