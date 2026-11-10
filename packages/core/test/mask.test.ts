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
    'JWT',
    'APP_SALT',
    'SESSION_COOKIE',
    'cookieSecret',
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

describe('value shapes', () => {
  it.each([
    'Server=db.test;User Id=u;Password=fake0000;',
    'server=db.test;pwd=fake0000',
    'Password=fake0000',
  ])('masks a connection string with a password: %s', (value) => {
    expect(isSecretKey('CONNECTION_STRING', value)).toBe(true);
  });

  it('leaves a connection string without one', () => {
    expect(isSecretKey('CONNECTION_STRING', 'Server=db.test;Database=app')).toBe(false);
    expect(isSecretKey('NOTE', 'my-password=')).toBe(false);
  });

  it.each([
    'sk-fake0000',
    'sk_live_fake0000',
    'sk_test_fake0000',
    'ghp_fake0000',
    'gho_fake0000',
    'github_pat_fake0000',
    'xoxb-fake-0000',
    'xoxa-fake-0000',
    'xoxp-fake-0000',
    'AKIAFAKEFAKEFAKE0000',
    'eyJfake.fake.fake',
  ])('masks %s under a neutral key', (value) => {
    expect(isSecretKey('SOMETHING', value)).toBe(true);
    expect(isSecretKey('SOMETHING', `  ${value} `)).toBe(true);
  });

  it.each([
    'sk-',
    'skate',
    'AKIAshort',
    'AKIAFAKEFAKEFAKE00001',
    'eyJonly.two',
    'xoxz-fake',
    'ghp',
  ])('leaves %s plain', (value) => {
    expect(isSecretKey('SOMETHING', value)).toBe(false);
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
