import { argon2id } from '@noble/hashes/argon2';

export interface Argon2idParams {
  /** memory in KiB */
  m: number;
  /** iterations */
  t: number;
  /** parallelism */
  p: number;
  dkLen: number;
}

export type Argon2idImpl = (
  password: Uint8Array,
  salt: Uint8Array,
  params: Argon2idParams,
) => Promise<Uint8Array>;

/** Pure JS: fine in a browser, far too slow on Hermes, where the app injects a native one. */
export const nobleArgon2id: Argon2idImpl = async (password, salt, params) =>
  argon2id(password, salt, params);

let impl: Argon2idImpl = nobleArgon2id;

/** The app swaps in a native Argon2id; null goes back to the pure JS one. Output must be identical. */
export function setArgon2id(next: Argon2idImpl | null): void {
  impl = next ?? nobleArgon2id;
}

export const runArgon2id: Argon2idImpl = (password, salt, params) => impl(password, salt, params);
