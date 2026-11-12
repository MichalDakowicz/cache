import { describe, expect, it } from 'vitest';
import { qrKeyResult } from './qrKey';
import { fitSize } from './readQr';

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

describe('fitting an image for decoding', () => {
  it('keeps a small image as it is', () => {
    expect(fitSize(800, 600, 2000)).toEqual({ width: 800, height: 600 });
  });
  it('scales the longest side down, keeping the shape', () => {
    expect(fitSize(4000, 2000, 2000)).toEqual({ width: 2000, height: 1000 });
    expect(fitSize(1000, 5000, 2000)).toEqual({ width: 400, height: 2000 });
  });
  it('never returns an empty side', () => {
    expect(fitSize(10000, 1, 2000)).toEqual({ width: 2000, height: 1 });
  });
});
