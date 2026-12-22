import { describe, expect, it } from 'vitest';
import { isSavableTotp } from './totpValid';

const KEY = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

describe('the setup key field', () => {
  it('accepts an empty field, which removes the code', async () => {
    expect(await isSavableTotp('')).toBe(true);
    expect(await isSavableTotp('   ')).toBe(true);
  });
  it('accepts a setup key, with spaces and in lower case', async () => {
    expect(await isSavableTotp(KEY)).toBe(true);
    expect(await isSavableTotp('gezd gnbv gy3t qojq')).toBe(true);
  });
  it('accepts an otpauth link', async () => {
    expect(await isSavableTotp(` otpauth://totp/Site:me?secret=${KEY}&issuer=Site `)).toBe(true);
    expect(await isSavableTotp(`otpauth://totp/x?secret=${KEY}&algorithm=SHA256`)).toBe(true);
  });
  it('refuses what cannot make a code', async () => {
    expect(await isSavableTotp('hello!')).toBe(false);
    expect(await isSavableTotp('0189')).toBe(false);
    expect(await isSavableTotp('otpauth://totp/x')).toBe(false);
    expect(await isSavableTotp(`otpauth://totp/x?secret=${KEY}&algorithm=MD5`)).toBe(false);
    expect(await isSavableTotp(`otpauth://hotp/x?secret=${KEY}`)).toBe(false);
  });
});
