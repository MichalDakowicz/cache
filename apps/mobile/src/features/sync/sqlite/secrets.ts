import type {
  PieceItem,
  PieceRecord,
  PieceStore,
  SecretRowRecord,
  SecretsCopy,
  StoredKeyWrap,
  ContentTable,
} from '@cache/core';
import type { Runner } from './runner';

const parse = <T>(text: string): T => JSON.parse(text) as T;

type PieceRow = Omit<PieceRecord, 'vector'> & { vector: Uint8Array };

const toVector = (bytes: Uint8Array): Float32Array =>
  new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));

const toBytes = (vector: Float32Array): Uint8Array =>
  new Uint8Array(vector.buffer.slice(vector.byteOffset, vector.byteOffset + vector.byteLength));

type MetaPart = 'getMeta' | 'setMeta';

/** Ciphertext rows, the wrapped key and the vectors: never plaintext, as in the IndexedDB store. */
export function secretParts(run: Runner): Omit<SecretsCopy, MetaPart> & PieceStore {
  return {
    getSecretRows: (table) =>
      run.read(async (db) =>
        (
          await db.getAll<{ json: string }>('SELECT json FROM secret_rows WHERE tbl = ?', [table])
        ).map((r) => parse<SecretRowRecord>(r.json)),
      ),
    writeSecretRows: (table, put, removeIds) =>
      run.write(async (db) => {
        for (const id of removeIds) {
          await db.run('DELETE FROM secret_rows WHERE tbl = ? AND id = ?', [table, id]);
        }
        for (const r of put) {
          await db.run('INSERT OR REPLACE INTO secret_rows (tbl, id, json) VALUES (?, ?, ?)', [
            table,
            r.id,
            JSON.stringify(r),
          ]);
        }
      }),
    getKeyWrap: () =>
      run.read(async (db) => {
        const row = await db.getFirst<{ json: string }>('SELECT json FROM key_wrap WHERE id = 1');
        return row ? parse<StoredKeyWrap>(row.json) : null;
      }),
    setKeyWrap: (wrap) =>
      run.write(async (db) => {
        await db.run('INSERT OR REPLACE INTO key_wrap (id, json) VALUES (1, ?)', [
          JSON.stringify(wrap),
        ]);
      }),
    getPieceItems: () =>
      run.read(async (db) =>
        (await db.getAll<{ json: string }>('SELECT json FROM piece_items')).map((r) =>
          parse<PieceItem>(r.json),
        ),
      ),
    getPieces: () =>
      run.read(async (db) =>
        (
          await db.getAll<PieceRow>(
            'SELECT tbl AS "table", id, chunk, heading, content, vector FROM pieces',
          )
        ).map((p) => ({ ...p, table: p.table as ContentTable, vector: toVector(p.vector) })),
      ),
    writePieces: (table, id, item, pieces) =>
      run.write(async (db) => {
        await db.run('DELETE FROM pieces WHERE tbl = ? AND id = ?', [table, id]);
        for (const p of pieces) {
          await db.run(
            'INSERT INTO pieces (tbl, id, chunk, heading, content, vector) VALUES (?, ?, ?, ?, ?, ?)',
            [table, id, p.chunk, p.heading, p.content, toBytes(p.vector)],
          );
        }
        await db.run('DELETE FROM piece_items WHERE tbl = ? AND id = ?', [table, id]);
        if (item) {
          await db.run('INSERT INTO piece_items (tbl, id, json) VALUES (?, ?, ?)', [
            table,
            id,
            JSON.stringify(item),
          ]);
        }
      }),
    clearPieces: () =>
      run.write(async (db) => {
        await db.exec('DELETE FROM pieces');
        await db.exec('DELETE FROM piece_items');
      }),
  };
}
