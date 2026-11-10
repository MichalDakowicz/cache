import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SecretSession, VaultItem } from '@cache/core';

const clip = vi.hoisted(() => ({ copyPlain: vi.fn(), copySecret: vi.fn() }));
vi.mock('../../lib/clipboard', () => clip);
const live = vi.hoisted(() => ({ session: null as unknown }));
vi.mock('../lock/secretsSession', () => ({ secretsSession: () => live.session }));

const { buildVaultActions } = await import('./vaultActions');
const session = {} as SecretSession;
const login = (totp: string): VaultItem => ({
  id: 'a',
  title: 'Login',
  username: 'u',
  password: 'fake-pass',
  url: '',
  notes: '',
  totp,
  createdAt: '',
  updatedAt: '',
});
const make = (totp: string) =>
  buildVaultActions({
    current: {
      session,
      items: [login(totp)],
      reload: vi.fn(),
      drop: vi.fn(),
      show: vi.fn(),
      leave: vi.fn(),
      select: vi.fn(),
    },
  });
// making a code is async crypto that can outlast one macrotask; give it time to finish
const flush = () => new Promise((r) => setTimeout(r, 100));

beforeEach(() => {
  live.session = session;
  clip.copyPlain.mockReset().mockResolvedValue(true);
});

describe('copyCode', () => {
  it('copies the current code as plain text', async () => {
    make('JBSWY3DPEHPK3PXP').copyCode('a');
    await vi.waitFor(() => expect(clip.copyPlain).toHaveBeenCalled());
    await flush();
    expect(clip.copyPlain).toHaveBeenCalledTimes(1);
    expect(clip.copyPlain.mock.calls[0]?.[0]).toMatch(/^\d{6}$/);
  });

  it('copies nothing when the stored key cannot make a code', async () => {
    for (const bad of ['', '  ', '!!not a key!!', 'otpauth://hotp/x?secret=JBSWY3DPEHPK3PXP']) {
      make(bad).copyCode('a');
    }
    await flush();
    expect(clip.copyPlain).not.toHaveBeenCalled();
  });

  it('copies nothing when secrets are locked, before or while the code is made', async () => {
    live.session = null;
    make('JBSWY3DPEHPK3PXP').copyCode('a');
    await flush();
    expect(clip.copyPlain).not.toHaveBeenCalled();

    live.session = session;
    make('JBSWY3DPEHPK3PXP').copyCode('a');
    live.session = null;
    await flush();
    expect(clip.copyPlain).not.toHaveBeenCalled();
  });
});
