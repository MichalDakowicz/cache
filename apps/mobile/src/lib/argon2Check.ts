import type { Argon2idImpl } from '@cache/crypto';

const enc = new TextEncoder();
const PARAMS = { m: 64, t: 3, p: 1, dkLen: 32 };
// Computed with @noble/hashes (the reference the vault was built on); see argon2Check.test.ts.
const EXPECTED = '43f9d820779487c795966473004cd8c67a75941c4ddcced937bb995901b07c87';

const hex = (bytes: Uint8Array): string =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/**
 * Known-answer test with small parameters: does this Argon2id give the exact bytes the vault's
 * keys were made with? A native build that differs would derive another key from the same password.
 */
export async function argon2KnownAnswer(impl: Argon2idImpl): Promise<boolean> {
  try {
    const out = await impl(enc.encode('fake-password'), enc.encode('0123456789abcdef'), PARAMS);
    return hex(out) === EXPECTED;
  } catch {
    return false;
  }
}
