import type { SqlDriver, SqlValue } from './driver';

interface NodeStatement {
  run(...params: SqlValue[]): { lastInsertRowid: number | bigint };
  all(...params: SqlValue[]): unknown[];
  get(...params: SqlValue[]): unknown;
}
interface NodeDatabase {
  exec(sql: string): void;
  prepare(sql: string): NodeStatement;
  close(): void;
}

/** A SqlDriver on Node's own SQLite, for tests; there is no SQLCipher here, only the store's SQL. */
export function openNodeDriver(): SqlDriver & { closed: () => boolean } {
  // vite rewrites an imported `node:sqlite` to `sqlite`; the process hands out the built-in as is
  const node = globalThis as {
    process?: { getBuiltinModule?: (id: string) => unknown };
  };
  const { DatabaseSync } = node.process?.getBuiltinModule?.('node:sqlite') as {
    DatabaseSync: new (path: string) => NodeDatabase;
  };
  const db = new DatabaseSync(':memory:');
  let closed = false;
  const guard = () => {
    if (closed) throw new Error('The database is closed');
  };
  return {
    exec: async (sql) => {
      guard();
      db.exec(sql);
    },
    run: async (sql, params = []) => {
      guard();
      return { lastInsertRowId: Number(db.prepare(sql).run(...params).lastInsertRowid) };
    },
    getAll: async <T>(sql: string, params: SqlValue[] = []) => {
      guard();
      return db.prepare(sql).all(...params) as T[];
    },
    getFirst: async <T>(sql: string, params: SqlValue[] = []) => {
      guard();
      return (db.prepare(sql).get(...params) as T | undefined) ?? null;
    },
    close: async () => {
      if (closed) return;
      closed = true;
      db.close();
    },
    closed: () => closed,
  };
}
