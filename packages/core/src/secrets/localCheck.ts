import type { SupabaseClient } from '@supabase/supabase-js';
import { unwrapDataKey } from '@cache/crypto';
import { checkPasswordOnServer, type ConfirmResult } from '../devices';
import { readKeyWrap } from './copy';
import { byteaToB64 } from './bytea';

type CheckStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const KEY = 'cache-local-check';
/** Failed tries in a row before the device makes the owner wait. */
export const LOCAL_CHECK_TRIES = 5;
/** The wait after each run of misses: 1, 5, 15 minutes, then an hour every time. */
export const LOCAL_CHECK_WAITS_MS = [60_000, 300_000, 900_000, 3_600_000];

interface Counters {
  fails: number;
  until: number;
  /** Runs of misses so far; picks the next wait. */
  strikes: number;
}

function read(storage: CheckStorage): Counters {
  try {
    const raw = JSON.parse(storage.getItem(KEY) ?? '') as Partial<Counters>;
    return {
      fails: Number.isFinite(raw.fails) ? Number(raw.fails) : 0,
      until: Number.isFinite(raw.until) ? Number(raw.until) : 0,
      strikes: Number.isFinite(raw.strikes) ? Number(raw.strikes) : 0,
    };
  } catch {
    return { fails: 0, until: 0, strikes: 0 };
  }
}

function write(storage: CheckStorage, counters: Counters | null): void {
  try {
    if (counters && (counters.fails > 0 || counters.until > 0 || counters.strikes > 0)) {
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
    const wait = LOCAL_CHECK_WAITS_MS[Math.min(counters.strikes, LOCAL_CHECK_WAITS_MS.length - 1)]!;
    write(storage, {
      fails: locked ? 0 : fails,
      until: locked ? now + wait : 0,
      strikes: locked ? counters.strikes + 1 : counters.strikes,
    });
    return locked ? 'rate-limited' : 'wrong-password';
  }
  write(storage, null);
  return 'ok';
}

/** `local`: the answer came from the device alone, so the server has not confirmed anything. */
export interface PasswordCheck {
  result: ConfirmResult;
  local: boolean;
}

/**
 * The password check of the lock screen: the server's when it can be asked, the device's own
 * only when it truly cannot: the browser says it is offline, or the call itself never got
 * through. A refused or missing session is not that, so it never falls back to the local check.
 */
export async function confirmPasswordOrLocal(
  client: SupabaseClient,
  password: string,
  storage: CheckStorage,
  knownOffline: boolean,
): Promise<PasswordCheck> {
  if (!knownOffline) {
    const result = await checkPasswordOnServer(client, password);
    if (result === 'no-session') return { result: 'unreachable', local: false };
    if (result === 'ok') write(storage, null);
    if (result !== 'unreachable') return { result, local: false };
  }
  return { result: await checkPasswordLocally(password, storage), local: true };
}
