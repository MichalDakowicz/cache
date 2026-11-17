import { createMMKV, type MMKV } from 'react-native-mmkv';
import * as SecureStore from 'expo-secure-store';
import { toBase64 } from '@cache/crypto';
import type { KeyValueStore } from '@cache/core';

const KEY_NAME = 'cache-kv-key-2';
const STORE_ID = 'cache-kv';

/** 24 random bytes as 32 base64 characters: AES-256 reads them as 32 key bytes, 192 bits of them random. */
function newKey(): string {
  return toBase64(crypto.getRandomValues(new Uint8Array(24)));
}

function storageKey(): string {
  const existing = SecureStore.getItem(KEY_NAME);
  if (existing) return existing;
  const key = newKey();
  SecureStore.setItem(KEY_NAME, key);
  return key;
}

let instance: MMKV | null = null;
const mmkv = (): MMKV =>
  (instance ??= createMMKV({
    id: STORE_ID,
    encryptionKey: storageKey(),
    encryptionType: 'AES-256',
  }));

/**
 * The one synchronous store for @cache/core (session, device identity and policy, lock state). MMKV
 * encrypts it with a random key that lives only in the Android Keystore through SecureStore; the
 * session in it is a secret and never goes anywhere plain.
 */
export const keyValue: KeyValueStore = {
  getItem: (key) => mmkv().getString(key) ?? null,
  setItem: (key, value) => mmkv().set(key, value),
  removeItem: (key) => {
    mmkv().remove(key);
  },
};

/** Every key in the store (MMKV can list them): the drafts are found by their prefix. */
export const storedKeys = (): string[] => mmkv().getAllKeys();

/**
 * Empties the store except `keep`, and replaces its encryption key, so the old key (and anything it
 * could still open) is gone from the Keystore.
 */
export function wipeKeyValue(keep: readonly string[]): void {
  const store = mmkv();
  const kept = keep.flatMap((key) => {
    const value = store.getString(key);
    return value === undefined ? [] : [[key, value] as const];
  });
  store.clearAll();
  const key = newKey();
  // the Keystore holds the new key before the file is re-keyed: a crash in between leaves an empty
  // file nothing can read (signed out), never a key that opens the old one. `recrypt` would re-key
  // with AES-128 (the first 16 characters); `encrypt` takes the type.
  SecureStore.setItem(KEY_NAME, key);
  store.encrypt(key, 'AES-256');
  kept.forEach(([name, value]) => store.set(name, value));
}
