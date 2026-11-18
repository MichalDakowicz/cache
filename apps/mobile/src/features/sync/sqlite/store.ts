import {
  coalesce,
  type LocalStore,
  type QueuedOp,
  type ServerRow,
  type SyncConflict,
} from '@cache/core';
import type { Query, SqlDriver } from './driver';
import { createRunner } from './runner';
import { ALL_TABLES, migrate } from './schema';
import { secretParts } from './secrets';

const parse = <T>(text: string): T => JSON.parse(text) as T;
const text = (value: unknown): string => JSON.stringify(value);

/** The seq is the row's own key, so it is not stored in the text (JSON leaves `undefined` out). */
const withoutSeq = (op: QueuedOp): string => text({ ...op, seq: undefined });

async function readQueue(db: Query): Promise<QueuedOp[]> {
  const rows = await db.getAll<{ seq: number; json: string }>(
    'SELECT seq, json FROM queue ORDER BY seq',
  );
  return rows.map((r) => ({ ...parse<Omit<QueuedOp, 'seq'>>(r.json), seq: r.seq }));
}

const PUT_CONFLICT = 'INSERT OR REPLACE INTO conflicts (tbl, id, json) VALUES (?, ?, ?)';

export interface SqliteStoreOptions {
  /** Runs after a wipe has emptied the file and closed it: the file and its key go. */
  destroy?: () => Promise<void>;
}

/**
 * The LocalStore on SQLite: the same contract as the IndexedDB store. All statements run one step
 * at a time and a write is one transaction, so `mutateQueue` sees the queue and changes it with
 * nothing in between. Once closed or wiped it refuses every call.
 */
export async function openSqliteStore(
  driver: SqlDriver,
  options: SqliteStoreOptions = {},
): Promise<LocalStore> {
  const run = createRunner(driver);
  try {
    await migrate(driver);
  } catch (e) {
    await run.retire();
    throw e;
  }

  return {
    ...secretParts(run),
    getMeta: <T>(key: string) =>
      run.read(async (db) => {
        const row = await db.getFirst<{ json: string }>('SELECT json FROM meta WHERE key = ?', [
          key,
        ]);
        return row ? parse<T>(row.json) : undefined;
      }),
    setMeta: (key, value) =>
      run.write(async (db) => {
        if (value === undefined) await db.run('DELETE FROM meta WHERE key = ?', [key]);
        else {
          await db.run('INSERT OR REPLACE INTO meta (key, json) VALUES (?, ?)', [key, text(value)]);
        }
      }),
    getRows: (table) =>
      run.read(async (db) =>
        (await db.getAll<{ json: string }>('SELECT json FROM rows WHERE tbl = ?', [table])).map(
          (r) => parse<ServerRow>(r.json),
        ),
      ),
    getRow: (table, id) =>
      run.read(async (db) => {
        const row = await db.getFirst<{ json: string }>(
          'SELECT json FROM rows WHERE tbl = ? AND id = ?',
          [table, id],
        );
        return row ? parse<ServerRow>(row.json) : null;
      }),
    putRows: (table, rows) =>
      run.write(async (db) => {
        for (const r of rows) {
          await db.run('INSERT OR REPLACE INTO rows (tbl, id, json) VALUES (?, ?, ?)', [
            table,
            r.id,
            text(r),
          ]);
        }
      }),
    deleteRows: (table, ids) =>
      run.write(async (db) => {
        for (const id of ids) {
          await db.run('DELETE FROM rows WHERE tbl = ? AND id = ?', [table, id]);
        }
      }),
    replaceRows: (table, rows) =>
      run.write(async (db) => {
        await db.run('DELETE FROM rows WHERE tbl = ?', [table]);
        for (const r of rows) {
          await db.run('INSERT OR REPLACE INTO rows (tbl, id, json) VALUES (?, ?, ?)', [
            table,
            r.id,
            text(r),
          ]);
        }
      }),
    enqueue: (op, opts) =>
      run.write(async (db) => {
        const plan = coalesce(await readQueue(db), op, opts?.busySeq);
        for (const seq of plan.remove) await db.run('DELETE FROM queue WHERE seq = ?', [seq]);
        if (plan.replace) {
          await db.run('UPDATE queue SET json = ? WHERE seq = ?', [
            withoutSeq(plan.replace),
            plan.replace.seq,
          ]);
          return plan.replace;
        }
        if (!plan.append) return { ...op, seq: 0 };
        const { lastInsertRowId } = await db.run('INSERT INTO queue (json) VALUES (?)', [
          text(plan.append),
        ]);
        return { ...plan.append, seq: lastInsertRowId };
      }),
    mutateQueue: (plan) =>
      run.write(async (db) => {
        const changes = plan(await readQueue(db));
        const { remove = [], put = [], append = [] } = changes;
        for (const seq of remove) await db.run('DELETE FROM queue WHERE seq = ?', [seq]);
        for (const op of put) {
          await db.run('UPDATE queue SET json = ? WHERE seq = ?', [withoutSeq(op), op.seq]);
        }
        const stored: QueuedOp[] = [];
        for (const op of append) {
          const { lastInsertRowId } = await db.run('INSERT INTO queue (json) VALUES (?)', [
            text(op),
          ]);
          stored.push({ ...op, seq: lastInsertRowId });
        }
        if (changes.putConflict) {
          const c = changes.putConflict;
          await db.run(PUT_CONFLICT, [c.table, c.id, text(c)]);
        }
        if (changes.removeConflict) {
          await db.run('DELETE FROM conflicts WHERE tbl = ? AND id = ?', [
            changes.removeConflict.table,
            changes.removeConflict.id,
          ]);
        }
        return stored;
      }),
    getQueue: () => run.read(readQueue),
    updateOp: (op) =>
      run.write(async (db) => {
        await db.run('UPDATE queue SET json = ? WHERE seq = ?', [withoutSeq(op), op.seq]);
      }),
    removeOp: (seq) =>
      run.write(async (db) => {
        await db.run('DELETE FROM queue WHERE seq = ?', [seq]);
      }),
    getConflicts: () =>
      run.read(async (db) =>
        (await db.getAll<{ json: string }>('SELECT json FROM conflicts')).map((r) =>
          parse<SyncConflict>(r.json),
        ),
      ),
    putConflict: (c) =>
      run.write(async (db) => {
        await db.run(PUT_CONFLICT, [c.table, c.id, text(c)]);
      }),
    removeConflict: (table, id) =>
      run.write(async (db) => {
        await db.run('DELETE FROM conflicts WHERE tbl = ? AND id = ?', [table, id]);
      }),
    deleteMeta: (key) =>
      run.write(async (db) => {
        await db.run('DELETE FROM meta WHERE key = ?', [key]);
      }),
    metaKeys: (prefix) =>
      run.read(async (db) =>
        (
          await db.getAll<{ key: string }>('SELECT key FROM meta WHERE substr(key, 1, ?) = ?', [
            prefix.length,
            prefix,
          ])
        ).map((r) => r.key),
      ),
    wipe: async () => {
      try {
        await run.retire(async (db) => {
          for (const table of ALL_TABLES) await db.exec(`DELETE FROM ${table}`);
        });
      } finally {
        await options.destroy?.();
      }
    },
    close: () => void run.retire().catch(() => undefined),
  };
}
