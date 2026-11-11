import { describe, expect, it } from 'vitest';
import { isValidTotp } from './totpValid';

const KEY = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

describe('the one-time code field', () => {
  it('accepts an empty field, which removes the code', async () => {
    expect(await isValidTotp('')).toBe(true);
    expect(await isValidTotp('   ')).toBe(true);
  });
  it('accepts a setup key, with spaces and in lower case', async () => {
    expect(await isValidTotp(KEY)).toBe(true);
    expect(await isValidTotp('gezd gnbv gy3t qojq')).toBe(true);
  });
  it('accepts an otpauth link', async () => {
    expect(await isValidTotp(` otpauth://totp/Site:me?secret=${KEY}&issuer=Site `)).toBe(true);
    expect(await isValidTotp(`otpauth://totp/x?secret=${KEY}&algorithm=SHA256`)).toBe(true);
  });
  it('refuses what cannot make a code', async () => {
    expect(await isValidTotp('hello!')).toBe(false);
    expect(await isValidTotp('0189')).toBe(false);
    expect(await isValidTotp('otpauth://totp/x')).toBe(false);
    expect(await isValidTotp(`otpauth://totp/x?secret=${KEY}&algorithm=MD5`)).toBe(false);
    expect(await isValidTotp(`otpauth://hotp/x?secret=${KEY}`)).toBe(false);
  });
});
