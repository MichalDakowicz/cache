import * as SecureStore from 'expo-secure-store';
import { fromBase64, toBase64 } from '@cache/crypto';
import type { Policy } from '@cache/core';
import { biometricKey } from '../../../modules/secret-guard';

/**
 * Where the raw data key waits between runs, by this phone's policy for secrets: 'none' in the
 * Keystore-encrypted store, 'biometric' sealed behind the fingerprint itself, 'password' nowhere.
 */
const PLAIN = 'cache-secrets-key';

export async function saveKey(policy: Policy, bytes: Uint8Array): Promise<void> {
  await forgetKey();
  if (policy === 'none') await SecureStore.setItemAsync(PLAIN, toBase64(bytes));
  else if (policy === 'biometric') await biometricKey.save(bytes);
}

/** The kept key, the caller's to zero. 'biometric' opens Android's prompt; null when cancelled. */
export async function loadKeyBytes(policy: Policy): Promise<Uint8Array | null> {
  if (policy === 'biometric') return biometricKey.load("Confirm it's you", 'Use password');
  if (policy !== 'none') return null;
  const kept = await SecureStore.getItemAsync(PLAIN);
  return kept ? fromBase64(kept) : null;
}

/** A fingerprint key is kept and still works: a newly enrolled finger destroys it. No prompt. */
export const fingerprintKeyKept = (): boolean => biometricKey.has();

export async function forgetKey(): Promise<void> {
  try {
    biometricKey.clear();
  } finally {
    await SecureStore.deleteItemAsync(PLAIN);
  }
}
