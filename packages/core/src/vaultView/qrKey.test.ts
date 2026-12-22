import { describe, expect, it } from 'vitest';
import { qrKeyResult } from './qrKey';

const KEY = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

describe('a decoded QR as a setup key', () => {
  it('takes an otpauth totp link, trimmed', () => {
    const link = `otpauth://totp/Site:me?secret=${KEY}&issuer=Site`;
    expect(qrKeyResult(` ${link}\n`)).toEqual({ ok: true, key: link });
  });
  it('says none when nothing was decoded', () => {
    expect(qrKeyResult(null)).toEqual({ ok: false, reason: 'none' });
  });
  it('refuses what is not a totp link', () => {
    for (const text of [
      'https://example.com',
      KEY,
      `otpauth://hotp/x?secret=${KEY}`,
      'otpauth://totp/x',
      'otpauth://totp/x?secret=!!!',
      '',
    ]) {
      expect(qrKeyResult(text)).toEqual({ ok: false, reason: 'not-key' });
    }
  });
});
