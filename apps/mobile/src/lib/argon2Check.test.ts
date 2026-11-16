import { nobleArgon2id } from '@cache/crypto';
import { describe, expect, it } from 'vitest';
import { argon2KnownAnswer } from './argon2Check';

describe('argon2KnownAnswer', () => {
  it('accepts the reference implementation', async () => {
    expect(await argon2KnownAnswer(nobleArgon2id)).toBe(true);
  });

  it('refuses an implementation with another output', async () => {
    expect(await argon2KnownAnswer(async () => new Uint8Array(32))).toBe(false);
    expect(
      await argon2KnownAnswer(async (pw, salt, p) => nobleArgon2id(pw, salt, { ...p, t: 2 })),
    ).toBe(false);
  });

  it('refuses one that throws', async () => {
    expect(
      await argon2KnownAnswer(async () => {
        throw new Error('native module missing');
      }),
    ).toBe(false);
  });
});
