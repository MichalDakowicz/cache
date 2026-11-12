const ALIVE_KEY = 'cache-tab-alive';
const OPEN_ONCE_KEY = 'cache-open-once';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/**
 * Marks this tab (sessionStorage) as running Cache and says whether it already was: true for a
 * reload or a restored tab, false for a fresh open, where no Cache tab survived. A fresh open
 * follows the Opening Cache policy only; being away while open is what the idle lock judges.
 * Unknown (storage refused) counts as fresh, so a broken store never locks anyone out.
 */
export function markTabAlive(storage: Store): boolean {
  try {
    const was = storage.getItem(ALIVE_KEY) !== null;
    storage.setItem(ALIVE_KEY, '1');
    return was;
  } catch {
    return false;
  }
}

/** A sign-in that reloads the page asks for the password once, so the reload opens without a lock. */
export function markOpenOnce(storage: Pick<Storage, 'setItem'>): void {
  try {
    storage.setItem(OPEN_ONCE_KEY, '1');
  } catch {
    /* the reload then asks once more */
  }
}

export function takeOpenOnce(storage: Store): boolean {
  try {
    const marked = storage.getItem(OPEN_ONCE_KEY) !== null;
    if (marked) storage.removeItem(OPEN_ONCE_KEY);
    return marked;
  } catch {
    return false;
  }
}
