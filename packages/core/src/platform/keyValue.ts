/** Synchronous key-value storage: `localStorage` on the web, an encrypted store on the phone. */
export type KeyValueStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

let custom: KeyValueStore | null = null;

/** The app says where plain settings live; null goes back to `localStorage`. */
export function setKeyValueStore(store: KeyValueStore | null): void {
  custom = store;
}

/** Read at every call, so a `localStorage` that appears or is stubbed later is still found. */
export const keyValueStore = (): KeyValueStore => custom ?? globalThis.localStorage;
