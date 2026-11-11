import { describe, expect, it } from 'vitest';
import { isValidTotp, totpCode, totpSecondsLeft, type TotpAlgorithm } from '../src/secrets/totp';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function base32(text: string): string {
  let bits = '';
  for (const b of new TextEncoder().encode(text)) bits += b.toString(2).padStart(8, '0');
  let out = '';
  for (let i = 0; i < bits.length; i += 5) {
    out += ALPHABET[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)];
  }
  return out;
}

// RFC 6238 appendix B: one ASCII seed per hash, 8 digits.
const SEEDS: Record<TotpAlgorithm, string> = {
  SHA1: base32('12345678901234567890'),
  SHA256: base32('12345678901234567890123456789012'),
  SHA512: base32('1234567890123456789012345678901234567890123456789012345678901234'),
};
const VECTORS: [number, Record<TotpAlgorithm, string>][] = [
  [59, { SHA1: '94287082', SHA256: '46119246', SHA512: '90693936' }],
  [1111111109, { SHA1: '07081804', SHA256: '68084774', SHA512: '25091201' }],
  [1111111111, { SHA1: '14050471', SHA256: '67062674', SHA512: '99943326' }],
  [1234567890, { SHA1: '89005924', SHA256: '91819424', SHA512: '93441116' }],
  [2000000000, { SHA1: '69279037', SHA256: '90698825', SHA512: '38618901' }],
  [20000000000, { SHA1: '65353130', SHA256: '77737706', SHA512: '47863826' }],
];

describe('totp RFC 6238 vectors', () => {
  for (const algorithm of ['SHA1', 'SHA256', 'SHA512'] as const) {
    it.each(VECTORS)(`${algorithm} t=%i`, async (t, codes) => {
      expect(await totpCode(SEEDS[algorithm], t * 1000, { digits: 8, algorithm })).toBe(
        codes[algorithm],
      );
    });
  }
});

describe('totp input', () => {
  it('defaults to 6 digits, 30 seconds, SHA1', async () => {
    expect(await totpCode(SEEDS.SHA1, 59000)).toBe('287082');
    expect(totpSecondsLeft(59000)).toBe(1);
  });

  it('reads otpauth uris with digits, period and algorithm', async () => {
    const uri = `otpauth://totp/Example:me@example.test?secret=${SEEDS.SHA256}&issuer=Example&algorithm=SHA256&digits=8`;
    expect(await totpCode(uri, 59000)).toBe('46119246');
    const slow = `otpauth://totp/x?secret=${SEEDS.SHA1}&period=60&digits=8`;
    expect(await totpCode(slow, 119000)).toBe('94287082');
  });

  it('accepts spaced, lowercase secrets', async () => {
    expect(await totpCode('jbsw y3dp ehpk 3pxp', 0)).toBe(await totpCode('JBSWY3DPEHPK3PXP', 0));
  });

  it('lets explicit options win over the uri', async () => {
    const uri = `otpauth://totp/x?secret=${SEEDS.SHA1}&digits=6`;
    expect(await totpCode(uri, 59000, { digits: 8 })).toBe('94287082');
  });

  it.each([
    ['not base32', '!!!!'],
    ['empty', ''],
    ['only padding', '===='],
    ['uri without secret', 'otpauth://totp/x?issuer=y'],
    ['hotp uri', `otpauth://hotp/x?secret=${SEEDS.SHA1}`],
    ['unknown algorithm', `otpauth://totp/x?secret=${SEEDS.SHA1}&algorithm=MD5`],
    ['bad digits', `otpauth://totp/x?secret=${SEEDS.SHA1}&digits=abc`],
    ['zero period', `otpauth://totp/x?secret=${SEEDS.SHA1}&period=0`],
    ['broken uri', 'otpauth://'],
  ])('throws invalid-totp for %s', async (_name, input) => {
    await expect(totpCode(input, 0)).rejects.toMatchObject({
      name: 'SecretsError',
      code: 'invalid-totp',
    });
  });
});

describe('isValidTotp', () => {
  it('accepts a bare key, a spaced key and a totp link', () => {
    expect(isValidTotp('JBSWY3DPEHPK3PXP')).toBe(true);
    expect(isValidTotp('jbsw y3dp ehpk 3pxp')).toBe(true);
    expect(
      isValidTotp(`otpauth://totp/x?secret=${SEEDS.SHA256}&algorithm=SHA256&digits=8&period=60`),
    ).toBe(true);
  });
  it.each([
    ['empty', ''],
    ['blank', '   '],
    ['not base32', '!!!!'],
    ['one stray character', 'A'],
    ['hotp link', `otpauth://hotp/x?secret=${SEEDS.SHA1}`],
    ['unknown algorithm', `otpauth://totp/x?secret=${SEEDS.SHA1}&algorithm=MD5`],
    ['zero period', `otpauth://totp/x?secret=${SEEDS.SHA1}&period=0`],
    ['bad digits', `otpauth://totp/x?secret=${SEEDS.SHA1}&digits=abc`],
    ['broken link', 'otpauth://'],
  ])('rejects %s', (_name, input) => {
    expect(isValidTotp(input)).toBe(false);
  });
});
