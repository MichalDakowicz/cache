import { describe, expect, it } from 'vitest';
import { normaliseServerAddress } from '../src/address';

describe('normaliseServerAddress', () => {
  it('defaults to https', () => {
    expect(normaliseServerAddress('cache.example.com')).toBe('https://cache.example.com');
  });
  it('strips trailing slashes, query and hash', () => {
    expect(normaliseServerAddress(' cache.example.com/ ')).toBe('https://cache.example.com');
    expect(normaliseServerAddress('https://cache.example.com/app/?x=1#y')).toBe(
      'https://cache.example.com/app',
    );
  });
  it('keeps an explicit http scheme and port', () => {
    expect(normaliseServerAddress('http://localhost:5173')).toBe('http://localhost:5173');
  });
  it('rejects empty and non-http input', () => {
    expect(normaliseServerAddress('   ')).toBeNull();
    expect(normaliseServerAddress('ftp://cache.example.com')).toBeNull();
    expect(normaliseServerAddress('https://')).toBeNull();
  });
});
