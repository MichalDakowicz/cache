import { describe, expect, it } from 'vitest';
import { addressFromQr } from './serverQr';

describe('addressFromQr', () => {
  it('reads an https address like a typed one', () => {
    expect(addressFromQr('https://cache.example.com/')).toBe('https://cache.example.com');
    expect(addressFromQr('  https://cache.example.com/app  ')).toBe(
      'https://cache.example.com/app',
    );
  });

  it('accepts http too, since a typed address may be one', () => {
    expect(addressFromQr('http://192.168.1.5:5200')).toBe('http://192.168.1.5:5200');
  });

  it('ignores everything that is not a web address', () => {
    expect(addressFromQr('cache.example.com')).toBeNull();
    expect(addressFromQr('WIFI:T:WPA;S:home;P:secret;;')).toBeNull();
    expect(addressFromQr('otpauth://totp/x?secret=abc')).toBeNull();
    expect(addressFromQr('javascript:alert(1)')).toBeNull();
    expect(addressFromQr('https://')).toBeNull();
    expect(addressFromQr('')).toBeNull();
  });
});
