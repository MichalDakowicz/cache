import { describe, expect, it } from 'vitest';
import type { VaultItem } from '@cache/core';
import { nameOnly, showTrashedLogins } from './trashedLogins';

const item = (id: string, title: string): VaultItem => ({
  id,
  title,
  username: 'someone',
  password: 'fake-secret-value',
  url: 'example.com',
  notes: 'fake note',
  totp: 'FAKEKEY',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-02-01T00:00:00Z',
});

describe('trashed logins', () => {
  it('keep a name and a date, and nothing a login keeps secret', () => {
    const out = nameOnly([item('a', 'Steam'), item('b', 'GitHub')]);
    expect(out).toEqual([
      { id: 'a', title: 'Steam', updatedAt: '2026-02-01T00:00:00Z' },
      { id: 'b', title: 'GitHub', updatedAt: '2026-02-01T00:00:00Z' },
    ]);
    expect(JSON.stringify(out)).not.toMatch(/fake|someone|example/);
  });

  it('show only in the Trash, with secrets open and no filter', () => {
    expect(showTrashedLogins('trash', true, false)).toBe(true);
    expect(showTrashedLogins('trash', false, false)).toBe(false);
    expect(showTrashedLogins('trash', true, true)).toBe(false);
    expect(showTrashedLogins('notes', true, false)).toBe(false);
    expect(showTrashedLogins('archive', true, false)).toBe(false);
  });
});
