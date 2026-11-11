import { useSyncExternalStore } from 'react';

const DB = 'cache-device';
const STORE = 'keys';
const SLOT = 'secrets';

/** Whether a key is kept on this device; 'unknown' until the first read. */
export type KeptKey = 'unknown' | 'yes' | 'no';

let kept: KeptKey = 'unknown';
const listeners = new Set<() => void>();

function setKept(next: KeptKey): void {
  if (next === kept) return;
  kept = next;
  listeners.forEach((l) => l());
}

/** The same answer for code outside React. */
export const keptKey = (): KeptKey => kept;

export function useKeptKey(): KeptKey {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    () => kept,
  );
}

/** A stalled or blocked database must not leave the board blank: no answer means no key. */
export const OPEN_TIMEOUT_MS = 1500;

/** IndexedDB stores a CryptoKey by structured clone, so only the non-extractable handle is kept. */
function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let gaveUp = false;
    const giveUp = () => {
      gaveUp = true;
      reject(new Error('indexeddb unavailable'));
    };
    const timer = setTimeout(giveUp, OPEN_TIMEOUT_MS);
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => {
      clearTimeout(timer);
      // too late: nobody is waiting, so do not leave the connection open
      if (gaveUp) request.result.close();
      else resolve(request.result);
    };
    request.onerror = () => {
      clearTimeout(timer);
      reject(request.error);
    };
    request.onblocked = () => {
      clearTimeout(timer);
      giveUp();
    };
  });
}

async function run<T>(mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest<T>) {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = act(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

/** Never throws: where IndexedDB is unavailable the device simply asks for the password. */
export async function saveDeviceKey(key: CryptoKey): Promise<void> {
  try {
    await run('readwrite', (s) => s.put(key, SLOT));
    setKept('yes');
  } catch {
    setKept('no');
  }
}

export async function loadDeviceKey(): Promise<CryptoKey | null> {
  try {
    const key = await run('readonly', (s) => s.get(SLOT));
    const found = key instanceof CryptoKey;
    setKept(found ? 'yes' : 'no');
    return found ? key : null;
  } catch {
    setKept('no');
    return null;
  }
}

/** Says there is no key only once the delete went through; a database that would not open proves nothing. */
export async function forgetDeviceKey(): Promise<void> {
  try {
    await run('readwrite', (s) => s.delete(SLOT));
    setKept('no');
  } catch {
    /* the key may still be there: kept stays as it was */
  }
}
