import { describe, expect, it } from 'vitest';
import {
  deriveAuthSecret,
  fromBase64,
  generateDataKey,
  toBase64,
  unwrapDataKey,
  wrapDataKey,
  type KdfParams,
} from '../src';

const fast: KdfParams = { m: 64, t: 1, p: 1 };
const ID = 'owner@cache.invalid';

describe('deriveAuthSecret', () => {
  it('is deterministic and url-safe, and short enough for GoTrue', () => {
    const a = deriveAuthSecret('fake-password', ID, fast);
    expect(deriveAuthSecret('fake-password', ID, fast)).toBe(a);
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a).not.toContain('fake-password');
  });

  it('changes with the password and the identity', () => {
    const a = deriveAuthSecret('fake-password', ID, fast);
    expect(deriveAuthSecret('fake-password-2', ID, fast)).not.toBe(a);
    expect(deriveAuthSecret('fake-password', 'other@cache.invalid', fast)).not.toBe(a);
  });

  it('is not the vault derivation: the auth salt cannot unwrap a wrapped key', async () => {
    const wrapped = await wrapDataKey(await generateDataKey(), 'fake-password', fast);
    const authSalt = new TextEncoder().encode('cache-auth-v1:' + ID);
    await expect(
      unwrapDataKey({ ...wrapped, salt: toBase64(authSalt) }, 'fake-password'),
    ).rejects.toThrow();
    expect(fromBase64(wrapped.salt)).toHaveLength(16);
    // sending the derived secret as the vault password does not unwrap either
    await expect(
      unwrapDataKey(wrapped, deriveAuthSecret('fake-password', ID, fast)),
    ).rejects.toThrow();
  });
});

describe('unicode normalisation', () => {
  const precomposed = 'zażółć-ą-haslo';
  const decomposed = precomposed.replace('ą', 'ą');

  it('the two forms are different strings', () => {
    expect(decomposed).not.toBe(precomposed);
    expect('ą'.normalize('NFD')).toBe('ą');
  });

  it('gives the same auth secret for precomposed and decomposed input', () => {
    expect(deriveAuthSecret(decomposed, ID, fast)).toBe(deriveAuthSecret(precomposed, ID, fast));
  });

  it('gives the same vault key for precomposed and decomposed input', async () => {
    const dataKey = await generateDataKey();
    const wrapped = await wrapDataKey(dataKey, precomposed, fast);
    await expect(unwrapDataKey(wrapped, decomposed)).resolves.toBeDefined();
    const other = await wrapDataKey(dataKey, decomposed, fast);
    await expect(unwrapDataKey(other, precomposed)).resolves.toBeDefined();
  });
});

describe('known answer', () => {
  // scripts/setup-owner.mjs carries the same value; both break together if the derivation drifts.
  it('matches the value pinned in the recovery script', () => {
    expect(deriveAuthSecret('fake-password', ID)).toBe(
      'Q2KRJogKqKQ-2_uasmu2gihAqP0Zf9u68oEA1gwZZ8E',
    );
  });
});
