import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import type { SecretsCopy } from '@cache/core';

const { provider } = vi.hoisted(() => ({
  provider: { current: null as (() => Promise<SecretsCopy | null>) | null },
}));
vi.mock('@cache/core', async (original) => ({
  ...(await original<typeof import('@cache/core')>()),
  setSecretsCopyProvider: (next: (() => Promise<SecretsCopy | null>) | null) => {
    provider.current = next;
  },
}));

const { resumeSync, wipeLocalCopy } = await import('./syncInstance');

const row = {
  table: 'vault_items' as const,
  id: 'a',
  ciphertext: '\x00',
  nonce: '\x00',
  created_at: '2026-11-11T00:00:00Z',
};
const wrap = {
  wrapped_key: '\x00',
  nonce: '\x00',
  kdf_salt: '\x00',
  kdf_params: { m: 8, t: 1, p: 1 },
};
const databases = async () => (await indexedDB.databases()).map((d) => d.name);

describe('secret writes that race a wipe', () => {
  it('leave no database behind, and nothing for the next sign-in to find', async () => {
    const copy = await provider.current!();
    expect(copy).not.toBeNull();
    await copy!.writeSecretRows('vault_items', [row], []);
    expect(await databases()).toContain('cache-local');

    const wiping = wipeLocalCopy();
    const late = [
      copy!.writeSecretRows('vault_items', [{ ...row, id: 'b' }], []),
      copy!.setKeyWrap(wrap),
      copy!.setMeta('secrets-read:vault_items|live|', 0),
    ];
    await Promise.all([wiping, ...late]);
    // a reopening would be a macrotask or two behind the wipe
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(await databases()).not.toContain('cache-local');

    await resumeSync();
    const fresh = await provider.current!();
    expect(await fresh!.getSecretRows('vault_items')).toEqual([]);
    expect(await fresh!.getKeyWrap()).toBeNull();
    await copy!.writeSecretRows('vault_items', [row], []);
    expect(await fresh!.getSecretRows('vault_items')).toEqual([]);
  });
});
