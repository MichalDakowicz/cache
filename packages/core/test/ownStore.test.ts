import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { openIdbStore } from '../src/sync/idbStore';
import { createMemoryStore } from '../src/sync/memoryStore';
import type { LocalStore } from '../src/sync/localStore';
import type { PieceRecord } from '../src/sync/pieceStore';

const done = <T>(r: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });

/** A database exactly as version 2 of the app left it. */
async function versionTwo(name: string): Promise<void> {
  const req = indexedDB.open(name, 2);
  req.onupgradeneeded = () => {
    const db = req.result;
    db.createObjectStore('notes', { keyPath: 'id' });
    db.createObjectStore('docs', { keyPath: 'id' });
    db.createObjectStore('queue', { keyPath: 'seq', autoIncrement: true });
    db.createObjectStore('conflicts', { keyPath: ['table', 'id'] });
    db.createObjectStore('meta');
    db.createObjectStore('secret_rows', { keyPath: ['table', 'id'] });
    db.createObjectStore('key_wrap');
  };
  const db = await done(req);
  const tx = db.transaction(['notes', 'secret_rows'], 'readwrite');
  tx.objectStore('notes').put({ id: 'n1', updated_at: 'u1', body: 'kept' });
  tx.objectStore('secret_rows').put({ table: 'vault_items', id: 'v1', ciphertext: 'c' });
  await new Promise<void>((resolve) => {
    tx.oncomplete = () => resolve();
  });
  db.close();
}

const piece = (id: string, chunk: number, table: 'notes' | 'docs' = 'notes'): PieceRecord => ({
  table,
  id,
  chunk,
  heading: 'h',
  content: `c${chunk}`,
  vector: new Float32Array([chunk, 1]),
});

function behaves(name: string, open: () => Promise<LocalStore>) {
  describe(`${name}: vectors`, () => {
    it('holds an item as a unit: a write replaces every piece it had', async () => {
      const store = await open();
      const item = { table: 'notes' as const, id: 'a', hash: 'h1', model: 'm', pieces: 3 };
      await store.writePieces('notes', 'a', item, [piece('a', 0), piece('a', 1), piece('a', 2)]);
      await store.writePieces('notes', 'b', { ...item, id: 'b' }, [piece('b', 0)]);
      await store.writePieces('docs', 'a', { ...item, table: 'docs' }, [piece('a', 0, 'docs')]);
      await store.writePieces('notes', 'a', { ...item, hash: 'h2' }, [piece('a', 0)]);

      const pieces = await store.getPieces();
      expect(pieces.filter((p) => p.table === 'notes' && p.id === 'a')).toHaveLength(1);
      expect(pieces).toHaveLength(3);
      expect(pieces[0]!.vector).toBeInstanceOf(Float32Array);
      const marks = await store.getPieceItems();
      expect(marks.find((i) => i.id === 'a' && i.table === 'notes')?.hash).toBe('h2');

      await store.writePieces('notes', 'a', null, []);
      expect((await store.getPieces()).map((p) => `${p.table}:${p.id}`).sort()).toEqual([
        'docs:a',
        'notes:b',
      ]);
      expect(await store.getPieceItems()).toHaveLength(2);
      store.close?.();
    });

    it('is emptied by clearPieces and by wipe', async () => {
      const store = await open();
      const item = { table: 'notes' as const, id: 'a', hash: 'h', model: 'm', pieces: 1 };
      await store.writePieces('notes', 'a', item, [piece('a', 0)]);
      await store.clearPieces();
      expect(await store.getPieces()).toEqual([]);
      expect(await store.getPieceItems()).toEqual([]);

      await store.writePieces('notes', 'a', item, [piece('a', 0)]);
      await store.wipe();
      expect(await store.getPieces()).toEqual([]);
      expect(await store.getPieceItems()).toEqual([]);
      store.close?.();
    });
  });
}

let n = 0;
behaves('IndexedDB store', () => openIdbStore(`cache-own-${++n}`));
behaves('memory store', async () => createMemoryStore());

describe('IndexedDB upgrade from version 2', () => {
  it('keeps every existing store and adds the vector stores', async () => {
    await versionTwo('cache-own-upgrade');
    const store = await openIdbStore('cache-own-upgrade');
    expect(await store.getRow('notes', 'n1')).toMatchObject({ body: 'kept' });
    expect(await store.getSecretRows('vault_items')).toHaveLength(1);
    expect(await store.getPieces()).toEqual([]);
    await store.writePieces(
      'notes',
      'n1',
      { table: 'notes', id: 'n1', hash: 'h', model: 'm', pieces: 1 },
      [piece('n1', 0)],
    );
    store.close?.();

    const again = await openIdbStore('cache-own-upgrade');
    expect(await again.getPieces()).toHaveLength(1);
    expect(await again.getRow('notes', 'n1')).toMatchObject({ body: 'kept' });
    again.close?.();
  });
});
