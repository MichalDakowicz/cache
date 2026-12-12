import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { openIdbStore } from '../src/sync/idbStore';
import { liveWorkspaces, workspaceOf } from '../src/workspaces';

const done = <T>(r: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });

/** A database exactly as version 3 of the app left it: a note and a queued edit, no workspaces. */
async function versionThree(name: string): Promise<void> {
  const req = indexedDB.open(name, 3);
  req.onupgradeneeded = () => {
    const db = req.result;
    db.createObjectStore('notes', { keyPath: 'id' });
    db.createObjectStore('docs', { keyPath: 'id' });
    db.createObjectStore('queue', { keyPath: 'seq', autoIncrement: true });
    db.createObjectStore('conflicts', { keyPath: ['table', 'id'] });
    db.createObjectStore('meta');
    db.createObjectStore('secret_rows', { keyPath: ['table', 'id'] });
    db.createObjectStore('key_wrap');
    db.createObjectStore('pieces', { keyPath: ['table', 'id', 'chunk'] });
    db.createObjectStore('piece_items', { keyPath: ['table', 'id'] });
  };
  const db = await done(req);
  const tx = db.transaction(['notes', 'queue'], 'readwrite');
  tx.objectStore('notes').put({ id: 'n1', updated_at: 'u1', body: 'saved before workspaces' });
  tx.objectStore('queue').add({
    kind: 'update',
    table: 'notes',
    id: 'n1',
    patch: { pinned: true },
    baseUpdatedAt: 'u1',
    baseBody: null,
    at: 'now',
  });
  await new Promise<void>((resolve) => {
    tx.oncomplete = () => resolve();
  });
  db.close();
}

describe('IndexedDB upgrade from version 3', () => {
  it('keeps the notes and the queue, adds the workspaces store, and reads old notes as Main', async () => {
    await versionThree('cache-workspaces-upgrade');
    const store = await openIdbStore('cache-workspaces-upgrade');

    const old = await store.getRow('notes', 'n1');
    expect(old).toMatchObject({ body: 'saved before workspaces' });
    expect(old).not.toHaveProperty('workspace_id');
    expect(await store.getQueue()).toHaveLength(1);
    expect(await store.getRows('workspaces')).toEqual([]);

    // until the next pull has brought the workspaces down, nothing can say where the note is
    expect(workspaceOf(old!, [])).toBeNull();
    await store.replaceRows('workspaces', [
      { id: 'w0', updated_at: 'u', name: 'Main', is_main: true, position: 0 },
    ]);
    const rows = await store.getRows('workspaces');
    expect(workspaceOf(old!, liveWorkspaces(rows))).toBe('w0');
    store.close?.();

    const again = await openIdbStore('cache-workspaces-upgrade');
    expect((await again.getRows('workspaces')).map((r) => r.id)).toEqual(['w0']);
    await again.wipe();
    expect(await again.getRows('workspaces')).toEqual([]);
    again.close?.();
  });
});
