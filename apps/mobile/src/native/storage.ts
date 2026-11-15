import { createMMKV } from 'react-native-mmkv';
import * as SecureStore from 'expo-secure-store';

const KEY_NAME = 'cache-kv-key';

function storageKey(): string {
  const existing = SecureStore.getItem(KEY_NAME);
  if (existing) return existing;
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const key = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  SecureStore.setItem(KEY_NAME, key);
  return key;
}

/**
 * Synchronous key-value store for @cache/core (session, device settings). MMKV encrypts it with a
 * random key that only lives in the Android Keystore through SecureStore; it is never in plain storage.
 */
export function openKeyValueStore() {
  return createMMKV({ id: 'cache', encryptionKey: storageKey() });
}
