import { describe, expect, it } from 'vitest';
import { isMasked, isSecretKey } from '../src/secrets/mask';

describe('isSecretKey', () => {
  it.each([
    'SUPABASE_ANON_KEY',
    'API_KEY',
    'STRIPE_SECRET',
    'GITHUB_TOKEN',
    'DB_PASSWORD',
    'DB_PASS',
    'PRIVATE_KEY',
    'SENTRY_DSN',
    'AUTH_URL',
    'apiKey',
    'github-token',
    'JWT_SECRET_VALUE',
    'DB_PWD',
    'GOOGLE_CREDENTIALS',
    'AWS_CREDENTIAL_FILE',
    'SK_LIVE',
    'STRIPE_SK_TEST_KEY',
    'sk_live_abc',
  ])('masks %s', (key) => {
    expect(isSecretKey(key, 'x')).toBe(true);
  });

  it.each([
    'PORT',
    'SUPABASE_URL',
    'NODE_ENV',
    'KEYBOARD_LAYOUT',
    'SKIP_CI',
    'SKY_COLOR',
    'HOST',
    'LOG_LEVEL',
  ])('leaves %s plain', (key) => {
    expect(isSecretKey(key, 'value')).toBe(false);
  });

  it('masks urls with credentials whatever the key', () => {
    expect(isSecretKey('DATABASE_URL', 'postgres://user:fake-password-1@example.test/db')).toBe(
      true,
    );
    expect(isSecretKey('DATABASE_URL', 'postgres://example.test/db')).toBe(false);
    expect(isSecretKey('SITE', 'https://example.test:8080/path')).toBe(false);
    expect(isSecretKey('REDIS_URL', 'redis://:fake-pass@example.test:6379')).toBe(true);
    expect(isSecretKey('REDIS_URL', 'redis://example.test:6379')).toBe(false);
    expect(isSecretKey('REDIS_URL', 'redis://:6379')).toBe(false);
  });
});

describe('isMasked', () => {
  const entry = { key: 'PORT', value: '3000' };
  it('follows the rule without an override', () => {
    expect(isMasked(entry)).toBe(false);
    expect(isMasked({ key: 'API_KEY', value: 'x' })).toBe(true);
  });
  it('lets the per-key override win both ways', () => {
    expect(isMasked({ ...entry, masked: true })).toBe(true);
    expect(isMasked({ key: 'API_KEY', value: 'x', masked: false })).toBe(false);
  });
});
