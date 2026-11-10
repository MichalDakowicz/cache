import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authSecretFor } from '../src/authSecret';
import { FakeDb } from './secretsFake';

const db = new FakeDb();
vi.mock('../src/auth', () => ({ getClient: () => db }));

const S = await import('../src/secrets');
const KDF = { m: 8, t: 1, p: 1 };

beforeEach(() => {
  db.tables.clear();
  db.sent = [];
  db.authUpdates = [];
  db.failUpdates.clear();
  db.failAuthCalls.clear();
  db.authFailures.clear();
  db.noMatchUpdates.clear();
});

describe('changePassword ordering', () => {
  it('moves GoTrue to the new derived secret, then stores the new wrap', async () => {
    await S.setupSecrets('fake-old', { kdf: KDF });
    const oldWrap = JSON.stringify(db.rows('key_wrap'));
    await S.changePassword('fake-old', 'fake-new', { kdf: KDF });
    expect(db.authUpdates).toEqual([authSecretFor('fake-new')]);
    expect(JSON.stringify(db.rows('key_wrap'))).not.toBe(oldWrap);
    await expect(S.unlockSecrets('fake-new')).resolves.toBeDefined();
  });

  it('touches nothing when the old password is wrong', async () => {
    await S.setupSecrets('fake-old', { kdf: KDF });
    await expect(S.changePassword('fake-bad', 'fake-new', { kdf: KDF })).rejects.toMatchObject({
      code: 'wrong-password',
    });
    expect(db.authUpdates).toEqual([]);
  });

  it('keeps the old wrap when GoTrue refuses', async () => {
    await S.setupSecrets('fake-old', { kdf: KDF });
    const oldWrap = JSON.stringify(db.rows('key_wrap'));
    db.failAuthCalls.add(1);
    await expect(S.changePassword('fake-old', 'fake-new', { kdf: KDF })).rejects.toMatchObject({
      code: 'request-failed',
    });
    expect(JSON.stringify(db.rows('key_wrap'))).toBe(oldWrap);
  });

  it('puts GoTrue back on the old secret when the wrap cannot be stored', async () => {
    await S.setupSecrets('fake-old', { kdf: KDF });
    db.failUpdates.add('key_wrap');
    await expect(S.changePassword('fake-old', 'fake-new', { kdf: KDF })).rejects.toMatchObject({
      code: 'request-failed',
    });
    expect(db.authUpdates).toEqual([authSecretFor('fake-new'), authSecretFor('fake-old')]);
    await expect(S.unlockSecrets('fake-old')).resolves.toBeDefined();
  });

  it('reports an inconsistent state when the rollback fails too', async () => {
    await S.setupSecrets('fake-old', { kdf: KDF });
    db.failUpdates.add('key_wrap');
    db.failAuthCalls.add(2);
    await expect(S.changePassword('fake-old', 'fake-new', { kdf: KDF })).rejects.toMatchObject({
      code: 'inconsistent',
    });
  });

  it('does not roll back when GoTrue clearly refuses (4xx)', async () => {
    await S.setupSecrets('fake-old', { kdf: KDF });
    db.authFailures.set(1, { error: new AuthApiError('weak', 422, 'weak_password') });
    await expect(S.changePassword('fake-old', 'fake-new', { kdf: KDF })).rejects.toMatchObject({
      code: 'request-failed',
    });
    expect(db.authUpdates).toEqual([authSecretFor('fake-new')]);
  });

  it('rolls back after a network failure, which may have gone through', async () => {
    await S.setupSecrets('fake-old', { kdf: KDF });
    const oldWrap = JSON.stringify(db.rows('key_wrap'));
    db.authFailures.set(1, { error: new AuthRetryableFetchError('timeout', 0) });
    await expect(S.changePassword('fake-old', 'fake-new', { kdf: KDF })).rejects.toMatchObject({
      code: 'request-failed',
    });
    expect(db.authUpdates).toEqual([authSecretFor('fake-new'), authSecretFor('fake-old')]);
    expect(JSON.stringify(db.rows('key_wrap'))).toBe(oldWrap);
  });

  it('rolls back after a thrown error too', async () => {
    await S.setupSecrets('fake-old', { kdf: KDF });
    db.authFailures.set(1, { error: new TypeError('Failed to fetch'), thrown: true });
    await expect(S.changePassword('fake-old', 'fake-new', { kdf: KDF })).rejects.toMatchObject({
      code: 'request-failed',
    });
    expect(db.authUpdates).toEqual([authSecretFor('fake-new'), authSecretFor('fake-old')]);
  });

  it('reports an inconsistent state when an unclear failure cannot be rolled back', async () => {
    await S.setupSecrets('fake-old', { kdf: KDF });
    db.authFailures.set(1, { error: new AuthRetryableFetchError('timeout', 0) });
    db.failAuthCalls.add(2);
    await expect(S.changePassword('fake-old', 'fake-new', { kdf: KDF })).rejects.toMatchObject({
      code: 'inconsistent',
    });
  });

  it('rolls back when the wrap update changes no row', async () => {
    await S.setupSecrets('fake-old', { kdf: KDF });
    const oldWrap = JSON.stringify(db.rows('key_wrap'));
    db.noMatchUpdates.add('key_wrap');
    await expect(S.changePassword('fake-old', 'fake-new', { kdf: KDF })).rejects.toMatchObject({
      code: 'request-failed',
    });
    expect(db.authUpdates).toEqual([authSecretFor('fake-new'), authSecretFor('fake-old')]);
    expect(JSON.stringify(db.rows('key_wrap'))).toBe(oldWrap);
  });
});
