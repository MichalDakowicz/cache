import { describe, expect, it } from 'vitest';
import {
  groupCode,
  oneTimeView,
  RING_LENGTH,
  ringOffset,
  totpPeriod,
  untilNextSecond,
} from './otpView';

// RFC 6238 appendix B: the ASCII key "12345678901234567890" in base32
const KEY = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

const SHA256_KEY = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZA';
const SHA512_KEY =
  'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNA';

describe('grouping', () => {
  it('reads six digits as 3+3 and eight as 4+4', () => {
    expect(groupCode('482913')).toBe('482 913');
    expect(groupCode('48291357')).toBe('4829 1357');
    expect(groupCode('1234567')).toBe('1234567');
  });
});

describe('the ring', () => {
  it('is full at the start of a window and empty at its end', () => {
    expect(ringOffset(30, 30)).toBe(0);
    expect(ringOffset(0, 30)).toBeCloseTo(RING_LENGTH);
    expect(ringOffset(19, 30)).toBeCloseTo(18.4, 1);
  });
  it('stays inside the circle whatever it is given', () => {
    expect(ringOffset(45, 30)).toBe(0);
    expect(ringOffset(-3, 30)).toBeCloseTo(RING_LENGTH);
  });
});

describe('the window', () => {
  it('takes the period from an otpauth link, thirty seconds otherwise', () => {
    expect(totpPeriod(KEY)).toBe(30);
    expect(totpPeriod(`otpauth://totp/x?secret=${KEY}&period=60`)).toBe(60);
    expect(totpPeriod(`otpauth://totp/x?secret=${KEY}&period=0`)).toBe(30);
    expect(totpPeriod(`otpauth://totp/x?secret=${KEY}&period=abc`)).toBe(30);
    expect(totpPeriod('otpauth://')).toBe(30);
  });
  it('counts the seconds left from the clock', async () => {
    const view = await oneTimeView(KEY, 59_000);
    expect(view).toEqual({ code: '287082', left: 1, period: 30 });
    expect((await oneTimeView(KEY, 60_000))?.left).toBe(30);
  });
  it('honours digits and period in a link', async () => {
    const eight = await oneTimeView(`otpauth://totp/x?secret=${KEY}&digits=8`, 59_000);
    expect(eight).toEqual({ code: '94287082', left: 1, period: 30 });
    const slow = await oneTimeView(`otpauth://totp/x?secret=${KEY}&period=60`, 20_000);
    expect(slow?.left).toBe(40);
    expect(slow?.period).toBe(60);
  });
  it('makes eight digits with SHA-256 and SHA-512 over a sixty second window', async () => {
    const link = (key: string, algorithm: string) =>
      `otpauth://totp/x?secret=${key}&algorithm=${algorithm}&digits=8&period=60`;
    const sha256 = await oneTimeView(link(SHA256_KEY, 'SHA256'), 119_000);
    expect(sha256).toEqual({ code: '46119246', left: 1, period: 60 });
    const sha512 = await oneTimeView(link(SHA512_KEY, 'SHA512'), 119_000);
    expect(sha512).toEqual({ code: '90693936', left: 1, period: 60 });
    expect(groupCode(sha512?.code ?? '')).toBe('9069 3936');
  });
  it('gives nothing for a key that cannot make a code', async () => {
    expect(await oneTimeView('not a key!', 0)).toBeNull();
    expect(await oneTimeView('otpauth://hotp/x?secret=ABC', 0)).toBeNull();
    expect(await oneTimeView(`otpauth://totp/x?secret=${KEY}&algorithm=MD5`, 0)).toBeNull();
    expect(await oneTimeView(`otpauth://totp/x?secret=${KEY}&period=0`, 0)).toBeNull();
  });
  it('ticks just after the next whole second', () => {
    expect(untilNextSecond(10_000)).toBe(1030);
    expect(untilNextSecond(10_999)).toBe(31);
  });
});
