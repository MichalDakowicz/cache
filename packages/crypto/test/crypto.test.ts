import { describe, expect, it } from 'vitest';
import {
  decryptSecret,
  encryptSecret,
  fromBase64,
  generateDataKey,
  rewrapDataKey,
  toBase64,
  unwrapDataKey,
  wrapDataKey,
  type KdfParams,
} from '../src';

const fast: KdfParams = { m: 64, t: 1, p: 1 };

describe('secrets', () => {
  it('roundtrips with a fresh nonce each time', async () => {
    const key = await generateDataKey();
    const a = await encryptSecret(key, 'API_KEY=abc');
    const b = await encryptSecret(key, 'API_KEY=abc');
    expect(a.nonce).not.toBe(b.nonce);
    expect(await decryptSecret(key, a)).toBe('API_KEY=abc');
  });

  it('detects tampering with ciphertext and nonce', async () => {
    const key = await generateDataKey();
    const s = await encryptSecret(key, 'hunter2');
    const bytes = fromBase64(s.ciphertext);
    bytes[0] = (bytes[0] ?? 0) ^ 1;
    await expect(decryptSecret(key, { ...s, ciphertext: toBase64(bytes) })).rejects.toThrow();
    const other = await encryptSecret(key, 'x');
    await expect(decryptSecret(key, { ...s, nonce: other.nonce })).rejects.toThrow();
  });

  it('rejects a different data key', async () => {
    const s = await encryptSecret(await generateDataKey(), 'x');
    await expect(decryptSecret(await generateDataKey(), s)).rejects.toThrow();
  });
});

describe('wrapped data key', () => {
  it('unwraps with the right password and decrypts existing secrets', async () => {
    const key = await generateDataKey();
    const secret = await encryptSecret(key, 'token');
    const wrapped = await wrapDataKey(key, 'correct horse', fast);
    const restored = await unwrapDataKey(wrapped, 'correct horse');
    expect(await decryptSecret(restored, secret)).toBe('token');
  });

  it('fails with the wrong password', async () => {
    const wrapped = await wrapDataKey(await generateDataKey(), 'right', fast);
    await expect(unwrapDataKey(wrapped, 'wrong')).rejects.toThrow();
  });

  it('detects a tampered wrapped key', async () => {
    const wrapped = await wrapDataKey(await generateDataKey(), 'pw', fast);
    const bytes = fromBase64(wrapped.ciphertext);
    bytes[0] = (bytes[0] ?? 0) ^ 1;
    await expect(
      unwrapDataKey({ ...wrapped, ciphertext: toBase64(bytes) }, 'pw'),
    ).rejects.toThrow();
  });

  it('password change re-wraps without re-encrypting secrets', async () => {
    const key = await generateDataKey();
    const secret = await encryptSecret(key, 'db-password');
    const before = await wrapDataKey(key, 'old', fast);
    const after = await rewrapDataKey('old', 'new', before);

    expect(after.ciphertext).not.toBe(before.ciphertext);
    expect(after.salt).not.toBe(before.salt);
    await expect(unwrapDataKey(after, 'old')).rejects.toThrow();
    const restored = await unwrapDataKey(after, 'new');
    // the stored secret is untouched and still opens
    expect(await decryptSecret(restored, secret)).toBe('db-password');
  });

  it('rewrap with a wrong old password fails', async () => {
    const wrapped = await wrapDataKey(await generateDataKey(), 'old', fast);
    await expect(rewrapDataKey('nope', 'new', wrapped)).rejects.toThrow();
  });
});
