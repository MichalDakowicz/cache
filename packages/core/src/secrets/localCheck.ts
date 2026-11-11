import type { SupabaseClient } from '@supabase/supabase-js';
import { unwrapDataKey } from '@cache/crypto';
import { confirmPassword, type ConfirmResult } from '../devices';
import { readKeyWrap } from './copy';
import { byteaToB64 } from './bytea';

type CheckStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const KEY = 'cache-local-check';
/** Failed tries in a row before the device makes the owner wait. */
export const LOCAL_CHECK_TRIES = 5;
export const LOCAL_CHECK_WAIT_MS = 60_000;

interface Counters {
  fails: number;
  until: number;
}

function read(storage: CheckStorage): Counters {
  try {
    const raw = JSON.parse(storage.getItem(KEY) ?? '') as Partial<Counters>;
    return {
      fails: Number.isFinite(raw.fails) ? Number(raw.fails) : 0,
      until: Number.isFinite(raw.until) ? Number(raw.until) : 0,
    };
  } catch {
    return { fails: 0, until: 0 };
  }
}

function write(storage: CheckStorage, counters: Counters | null): void {
  try {
    if (counters && (counters.fails > 0 || counters.until > 0)) {
      storage.setItem(KEY, JSON.stringify(counters));
    } else storage.removeItem(KEY);
  } catch {
    /* private mode: the wait lasts until the page reloads */
  }
}

/**
 * Checks the password on this device by unwrapping the wrapped data key kept from the server,
 * for when the server cannot be asked. After repeated misses it makes the owner wait; only the
 * counts and the time they end are kept, never anything derived from a password.
 */
export async function checkPasswordLocally(
  password: string,
  storage: CheckStorage,
  now: number = Date.now(),
): Promise<ConfirmResult> {
  const counters = read(storage);
  if (counters.until > now) return 'rate-limited';
  const kept = await readKeyWrap();
  if (!kept) return 'unreachable';
  try {
    await unwrapDataKey(
      {
        v: 1,
        salt: byteaToB64(kept.kdf_salt),
        params: kept.kdf_params,
        nonce: byteaToB64(kept.nonce),
        ciphertext: byteaToB64(kept.wrapped_key),
      },
      password,
    );
  } catch {
    const fails = counters.fails + 1;
    const locked = fails >= LOCAL_CHECK_TRIES;
    write(storage, { fails: locked ? 0 : fails, until: locked ? now + LOCAL_CHECK_WAIT_MS : 0 });
    return locked ? 'rate-limited' : 'wrong-password';
  }
  write(storage, null);
  return 'ok';
}

/**
 * The password check of the lock screen: the server's when it can be asked, the device's own
 * when it cannot (or is already known to be out of reach, so there is no call to wait for).
 */
export async function confirmPasswordOrLocal(
  client: SupabaseClient,
  password: string,
  storage: CheckStorage,
  knownOffline: boolean,
): Promise<ConfirmResult> {
  if (!knownOffline) {
    const result = await confirmPassword(client, password);
    if (result === 'ok') write(storage, null);
    if (result !== 'unreachable') return result;
  }
  return checkPasswordLocally(password, storage);
}
