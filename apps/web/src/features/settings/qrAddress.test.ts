import { describe, expect, it } from 'vitest';
import { qrAddress } from './qrAddress';

describe('qrAddress', () => {
  it('makes a bare host an https address', () => {
    expect(qrAddress('cache.example.com')).toBe('https://cache.example.com');
  });
  it('keeps a scheme and drops trailing slashes and spaces', () => {
    expect(qrAddress(' https://cache.example.com/ ')).toBe('https://cache.example.com');
    expect(qrAddress('http://192.168.1.4:8000')).toBe('http://192.168.1.4:8000');
    expect(qrAddress('http://cache.example.com')).toBe('http://cache.example.com');
  });
  it('keeps a sub-path, and drops credentials, query and fragment', () => {
    expect(qrAddress('https://me:secret@cache.example.com/app/x/?y=1#z')).toBe(
      'https://cache.example.com/app/x',
    );
    expect(qrAddress('cache.example.com:8443/path')).toBe('https://cache.example.com:8443/path');
  });
  it('only carries http and https', () => {
    expect(qrAddress('ftp://cache.example.com')).toBe('');
    expect(qrAddress('javascript://cache.example.com/%0Aalert(1)')).toBe('');
  });
  it('writes an international host in punycode', () => {
    expect(qrAddress('https://café.example')).toBe('https://xn--caf-dma.example');
  });
  it('has nothing for an empty or unreadable address', () => {
    expect(qrAddress('  ')).toBe('');
    expect(qrAddress('https://')).toBe('');
  });
});
