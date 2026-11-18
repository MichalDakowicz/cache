import { createMemoryStore, type LocalStore } from '@cache/core';
import { destroyStoredCopy, openEncryptedDriver } from '../../native/sqliteCopy';
import { openSqliteStore } from './sqlite/store';

let durable = false;
let unreadable = false;

/**
 * The phone's copy of notes and docs: an encrypted SQLite file that survives the app being killed.
 * If it cannot be opened (damaged file, a build without SQLCipher) the copy lives in memory for
 * this run, as on the web when IndexedDB is missing, and the drafts in the key-value store stay.
 */
export async function openStore(): Promise<LocalStore> {
  try {
    const store = await openSqliteStore(await openEncryptedDriver(), {
      destroy: destroyStoredCopy,
    });
    durable = true;
    unreadable = false;
    return store;
  } catch {
    durable = false;
    unreadable = true;
    return createMemoryStore();
  }
}

/** False while the copy lives in memory: drafts then stay until the server has the text. */
export const isStoreDurable = (): boolean => durable;

/**
 * True when the file could not be opened in this run: it may still hold the last run's unsent
 * edits, which the memory copy does not know about. Cleared by the next open or by its removal.
 */
export const isCopyUnreadable = (): boolean => unreadable;

/** The file and key were removed: there is nothing left that could be unreadable. */
export const markCopyRemoved = (): void => {
  unreadable = false;
};
