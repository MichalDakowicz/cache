import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { openIdbStore } from '../src/sync/idbStore';
import { nextRun } from '../src/sync/pushBatch';
import { applyQueue } from '../src/sync/view';
import type { QueuedOp } from '../src/sync/types';

const op = (o: Partial<QueuedOp> & Pick<QueuedOp, 'seq' | 'table' | 'id'>): QueuedOp => ({
  kind: 'create',
  patch: {},
  baseUpdatedAt: null,
  baseBody: null,
  at: 't',
  ...o,
});

describe('image rows in sync', () => {
  it('wait for the note they belong to while it is still to be made', () => {
    const queue = [
      op({ seq: 1, table: 'notes', id: 'n1', state: 'parked-failed' }),
      op({ seq: 2, table: 'images', id: 'i1', patch: { note_id: 'n1' } }),
      op({ seq: 3, table: 'images', id: 'i2', patch: { doc_id: 'd1' } }),
    ];
    expect(nextRun(queue, new Set(), new Set(), true).map((o) => o.id)).toEqual(['i2']);
  });

  it('show a queued create with empty server columns', () => {
    const [row] = applyQueue(
      [],
      [op({ seq: 1, table: 'images', id: 'i1', patch: { note_id: 'n1', mime: 'image/webp' } })],
      'images',
    );
    expect(row).toMatchObject({
      id: 'i1',
      note_id: 'n1',
      doc_id: null,
      gone_at: null,
      pending: true,
    });
  });

  it('are kept in IndexedDB and go with a wipe', async () => {
    const store = await openIdbStore('cache-images-sync');
    await store.putRows('images', [{ id: 'i1', updated_at: 'u1', note_id: 'n1' }]);
    expect(await store.getRow('images', 'i1')).toMatchObject({ note_id: 'n1' });
    await store.wipe();
    expect(await store.getRows('images')).toEqual([]);
    store.close?.();
  });
});
