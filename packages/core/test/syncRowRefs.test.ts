import { describe, expect, it } from 'vitest';
import { harnessWithNote, permanentError } from './syncFake';

describe('which rows the queue holds', () => {
  it('names the rows with a refused edit, and every row with an edit waiting', async () => {
    const s = await harnessWithNote('a');
    expect(await s.engine.unsyncedRows()).toEqual([]);

    s.server.failNext(permanentError());
    await s.engine.update('notes', 'n1', { body: 'b' });
    await s.engine.update('notes', 'n1', { pinned: true });
    await s.engine.syncNow();

    expect(await s.engine.refusedRows()).toEqual([{ table: 'notes', id: 'n1' }]);
    expect(await s.engine.unsyncedRows()).toEqual([{ table: 'notes', id: 'n1' }]);

    await s.engine.discard('notes', 'n1');
    expect(await s.engine.refusedRows()).toEqual([]);
    expect(await s.engine.unsyncedRows()).toEqual([]);
  });
});
