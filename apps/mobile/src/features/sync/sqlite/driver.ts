export type SqlValue = string | number | null | Uint8Array;

/** What the store needs of a SQLite connection; expo-sqlite implements it on the phone, node:sqlite in tests. */
export interface SqlDriver {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: SqlValue[]): Promise<{ lastInsertRowId: number }>;
  getAll<T>(sql: string, params?: SqlValue[]): Promise<T[]>;
  getFirst<T>(sql: string, params?: SqlValue[]): Promise<T | null>;
  close(): Promise<void>;
}

/** The statements a step may run on the connection it holds. */
export type Query = Pick<SqlDriver, 'exec' | 'run' | 'getAll' | 'getFirst'>;
