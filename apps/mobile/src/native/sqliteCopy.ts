import * as SecureStore from 'expo-secure-store';
import * as SQLite from 'expo-sqlite';
import type { SqlDriver, SqlValue } from '../features/sync/sqlite/driver';

const DB_NAME = 'cache-local.db';
const KEY_NAME = 'cache-copy-key';
/** Written over the key the moment the copy is forgotten: whatever the file still holds is unreadable. */
const REVOKED = 'revoked';
const KEY_HEX = /^[0-9a-f]{64}$/;

const newKey = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');

async function removeFile(): Promise<void> {
  try {
    await SQLite.deleteDatabaseAsync(DB_NAME);
  } catch (e) {
    if (!/not found/i.test(String((e as Error)?.message ?? e))) throw e;
  }
}

/** Makes the key unusable at once (no waiting): a kill right after still leaves the file unreadable. */
export function revokeCopyKey(): void {
  try {
    SecureStore.setItem(KEY_NAME, REVOKED);
  } catch {
    // destroyStoredCopy runs next and removes it again
  }
}

/** Removes the file and its key. The key goes first: without it the file is only noise. */
export async function destroyStoredCopy(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY_NAME);
  await removeFile();
}

/** The key of the copy; a file with no usable key is unreadable, so it is replaced by a new one. */
async function copyKey(): Promise<string> {
  const kept = await SecureStore.getItemAsync(KEY_NAME);
  if (kept && KEY_HEX.test(kept)) return kept;
  await removeFile();
  const key = newKey();
  await SecureStore.setItemAsync(KEY_NAME, key);
  return key;
}

const params = (list: SqlValue[] | undefined): SqlValue[] => list ?? [];

function driverOf(db: SQLite.SQLiteDatabase): SqlDriver {
  return {
    exec: (sql) => db.execAsync(sql),
    run: async (sql, list) => ({
      lastInsertRowId: (await db.runAsync(sql, params(list))).lastInsertRowId,
    }),
    getAll: (sql, list) => db.getAllAsync(sql, params(list)),
    getFirst: (sql, list) => db.getFirstAsync(sql, params(list)),
    close: () => db.closeAsync(),
  };
}

/**
 * Opens the encrypted file. `PRAGMA key` is the first statement; a build without SQLCipher, a wrong
 * key or a damaged file is an error here (the copy then lives in memory), never a plaintext file.
 */
export async function openEncryptedDriver(): Promise<SqlDriver> {
  const key = await copyKey();
  const db = await SQLite.openDatabaseAsync(DB_NAME);
  try {
    await db.execAsync(`PRAGMA key = "x'${key}'"`);
    if (!(await db.getFirstAsync('PRAGMA cipher_version'))) {
      throw new Error('SQLCipher is missing from this build');
    }
    await db.getFirstAsync('SELECT count(*) FROM sqlite_master');
  } catch (e) {
    await db.closeAsync().catch(() => undefined);
    throw e;
  }
  return driverOf(db);
}
