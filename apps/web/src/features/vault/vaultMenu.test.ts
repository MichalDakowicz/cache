import { describe, expect, it, vi } from 'vitest';
import type { VaultItem } from '@cache/core';
import { vaultMenu } from './vaultMenu';
import type { VaultActions } from './vaultActions';

const pops = () => ({ generate: vi.fn(), history: vi.fn() });
const login = (over: Partial<VaultItem> = {}): VaultItem => ({
  id: 'x1',
  title: 'GitHub',
  username: 'me',
  password: 'fake-secret-value',
  url: 'github.com',
  notes: '',
  totp: '',
  createdAt: '',
  updatedAt: '',
  ...over,
});
const actions = () =>
  ({
    copyUsername: vi.fn(),
    copyPassword: vi.fn(),
    copyCode: vi.fn(),
    openSite: vi.fn(),
    trash: vi.fn(),
    setPassword: vi.fn(),
    save: vi.fn(),
  }) satisfies VaultActions;

describe('the login menu', () => {
  it('names only the title and acts by id', () => {
    const a = actions();
    const edit = vi.fn();
    const p = pops();
    const items = vaultMenu(login(), a, edit, p);
    expect(items[0]).toEqual({ kind: 'head', text: 'GitHub' });
    expect(JSON.stringify(items.filter((i) => i.kind !== 'item'))).not.toContain('fake-secret');
    for (const entry of items) if (entry.kind === 'item') entry.onSelect();
    expect(a.copyPassword).toHaveBeenCalledWith('x1');
    expect(a.trash).toHaveBeenCalledWith('x1');
    expect(edit).toHaveBeenCalledWith('x1');
    expect(p.generate).toHaveBeenCalledWith('x1');
    expect(p.history).toHaveBeenCalledWith('x1');
  });
  it('leaves out what the login has none of', () => {
    const labels = vaultMenu(login({ username: '', url: '' }), actions(), vi.fn(), pops()).flatMap(
      (i) => (i.kind === 'item' ? [i.label] : []),
    );
    expect(labels).toEqual([
      'Copy password',
      'Generate new password',
      'Password history',
      'Edit',
      'Delete',
    ]);
  });
  it('offers the one-time code, after the password, only with a key', () => {
    const labels = (totp: string) =>
      vaultMenu(login({ totp }), actions(), vi.fn(), pops()).flatMap((i) =>
        i.kind === 'item' ? [i.label] : [],
      );
    expect(labels('')).not.toContain('Copy one-time code');
    expect(labels('  ')).not.toContain('Copy one-time code');
    expect(labels('!!not a key')).not.toContain('Copy one-time code');
    expect(labels('otpauth://hotp/x?secret=JBSWY3DPEHPK3PXP')).not.toContain('Copy one-time code');
    const withKey = labels('JBSWY3DPEHPK3PXP');
    expect(withKey.indexOf('Copy one-time code')).toBe(withKey.indexOf('Copy password') + 1);
    const a = actions();
    for (const entry of vaultMenu(login({ totp: 'JBSWY3DPEHPK3PXP' }), a, vi.fn(), pops())) {
      if (entry.kind === 'item' && entry.label === 'Copy one-time code') {
        expect(entry.keys).toBe('Alt T');
        entry.onSelect();
      }
    }
    expect(a.copyCode).toHaveBeenCalledWith('x1');
  });
});
