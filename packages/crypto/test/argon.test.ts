import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AUTH_KDF_PARAMS,
  DEFAULT_KDF_PARAMS,
  deriveAuthSecret,
  deriveAuthSecretAsync,
  deriveKeyFromPassword,
  fromBase64,
  generateDataKey,
  nobleArgon2id,
  setArgon2id,
  toBase64,
  unwrapDataKey,
  wrapDataKey,
  type Argon2idImpl,
  type KdfParams,
} from '../src';
import { runArgon2id } from '../src/argon';

const enc = new TextEncoder();
const hex = (b: Uint8Array) => Buffer.from(b).toString('hex');
const ID = 'owner@cache.invalid';
const fast: KdfParams = { m: 64, t: 1, p: 1 };

afterEach(() => setArgon2id(null));

describe('the default Argon2id', () => {
  // Vectors computed with the synchronous @noble/hashes call the code made before injection existed.
  it('keeps the vault parameters byte for byte', async () => {
    const out = await runArgon2id(enc.encode('fake-password'), enc.encode('0123456789abcdef'), {
      ...DEFAULT_KDF_PARAMS,
      dkLen: 32,
    });
    expect(hex(out)).toBe('299717e463fcecf6d441b9a9c3346f44660a44e7616f6c64a75e68d9120fcae9');
  });

  it('keeps the sign-in parameters byte for byte', async () => {
    const out = await runArgon2id(enc.encode('fake-password'), enc.encode(`cache-auth-v1:${ID}`), {
      ...AUTH_KDF_PARAMS,
      dkLen: 32,
    });
    expect(hex(out)).toBe('43629126880aa8a43edbfb9ab26bb6822840a8fd197fdbbaf28100d60c1967c1');
    const secret = toBase64(out).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    expect(await deriveAuthSecretAsync('fake-password', ID)).toBe(secret);
    expect(deriveAuthSecret('fake-password', ID)).toBe(secret);
  });
});

describe('setArgon2id', () => {
  it('hands the password, salt and unchanged parameters to the injected function', async () => {
    const seen: Parameters<Argon2idImpl>[] = [];
    setArgon2id(async (password, salt, params) => {
      seen.push([password, salt, params]);
      return nobleArgon2id(password, salt, params);
    });
    const wrapped = await wrapDataKey(await generateDataKey(), 'fake-password', fast);
    await unwrapDataKey(wrapped, 'fake-password');
    await deriveAuthSecretAsync('fake-password', ID, fast);
    expect(seen).toHaveLength(3);
    for (const [, , params] of seen) expect(params).toEqual({ ...fast, dkLen: 32 });
    expect(new TextDecoder().decode(seen[2]?.[1])).toBe(`cache-auth-v1:${ID}`);
    expect(seen[1]?.[1]).toEqual(fromBase64(wrapped.salt));
  });

  it('is what derives the key, so a different output is a different key', async () => {
    const salt = new Uint8Array(16);
    const plain = vi.fn(nobleArgon2id);
    setArgon2id(plain);
    const a = await deriveKeyFromPassword('fake-password', salt, fast);
    expect(plain).toHaveBeenCalledOnce();
    setArgon2id(async () => new Uint8Array(32).fill(7));
    const b = await deriveKeyFromPassword('fake-password', salt, fast);
    const data = new Uint8Array(4);
    const iv = new Uint8Array(12);
    const seal = (k: CryptoKey) => crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, data);
    expect(hex(new Uint8Array(await seal(a)))).not.toBe(hex(new Uint8Array(await seal(b))));
  });

  it('null goes back to the pure JS one', async () => {
    setArgon2id(async () => new Uint8Array(32));
    setArgon2id(null);
    expect(await deriveAuthSecretAsync('fake-password', ID, fast)).toBe(
      deriveAuthSecret('fake-password', ID, fast),
    );
  });
});
