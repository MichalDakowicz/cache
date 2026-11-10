import { describe, expect, it } from 'vitest';
import { ownServerAddress } from './ownServer';

describe('ownServerAddress', () => {
  it('drops the scheme for https', () => {
    expect(ownServerAddress({ protocol: 'https:', host: 'cache.example.com' })).toBe(
      'cache.example.com',
    );
  });
  it('keeps the scheme for http', () => {
    expect(ownServerAddress({ protocol: 'http:', host: 'localhost:5173' })).toBe(
      'http://localhost:5173',
    );
  });
});
