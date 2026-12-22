import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryStore } from '../sync/memoryStore';
import { readMirroredList, setSecretsCopyProvider, type SecretsCopy } from './copy';
import { refreshSecretsCopy } from './refresh';

const server = vi.hoisted(() => ({
  session: true,
  failing: '',
  rows: {} as Record<string, Record<string, unknown>[]>,
}));

vi.mock('../auth', () => ({
  getClient: () => ({
    auth: { getSession: async () => ({ data: { session: server.session ? {} : null } }) },
    from: (table: string) => ({
      select: () => ({
        order: () => ({
          // the server never gives more than a thousand rows at once
          range: async (from: number, to: number) =>
            server.failing === table
              ? { data: null, error: { message: 'down' } }
              : { data: (server.rows[table] ?? []).slice(from, to + 1).slice(0, 1000) },
        }),
      }),
    }),
  }),
}));

const row = (id: string, more: Record<string, unknown> = {}) => ({
  id,
  ciphertext: '\\x01',
  nonce: '\\x02',
  created_at: '2026-01-01T00:00:00Z',
  trashed_at: null,
  ...more,
});

let store: SecretsCopy;

beforeEach(() => {
  const memory = createMemoryStore();
  store = memory;
  setSecretsCopyProvider(async () => store);
  server.session = true;
  server.failing = '';
  server.rows = {
    vault_items: [row('a'), row('gone', { trashed_at: '2026-02-01T00:00:00Z' })],
    env_projects: [row('p')],
    env_files: [row('f', { project_id: 'p' })],
  };
});

afterEach(() => setSecretsCopyProvider(null));

describe('refreshSecretsCopy', () => {
  it('makes lists readable offline that no screen ever asked for, empty ones too', async () => {
    await refreshSecretsCopy();
    expect((await readMirroredList('vault_items', 'live'))?.map((r) => r.id)).toEqual(['a']);
    expect((await readMirroredList('vault_items', 'trashed'))?.map((r) => r.id)).toEqual(['gone']);
    // null would mean "never read": an empty file must say it is empty, not that the server is needed
    expect(await readMirroredList('env_entries', 'live', { column: 'file_id', id: 'f' })).toEqual(
      [],
    );
    expect(await readMirroredList('vault_history', 'live', { column: 'item_id', id: 'a' })).toEqual(
      [],
    );
  });

  it('keeps every row of a table larger than one page', async () => {
    server.rows.vault_items = Array.from({ length: 2300 }, (_, i) => row(`i${i}`));
    await refreshSecretsCopy();
    expect(await readMirroredList('vault_items', 'live')).toHaveLength(2300);
  });

  it('writes only the sealed columns, whatever else a row carried', async () => {
    server.rows.vault_items = [row('a', { password: 'hunter2' })];
    await refreshSecretsCopy();
    expect(JSON.stringify(await store.getSecretRows('vault_items'))).not.toContain('hunter2');
  });

  it('drops what the server no longer has', async () => {
    await refreshSecretsCopy();
    server.rows.vault_items = [];
    await refreshSecretsCopy();
    expect(await readMirroredList('vault_items', 'live')).toEqual([]);
  });

  it('leaves the copy alone without a session or with a table that did not come', async () => {
    await refreshSecretsCopy();
    server.rows.vault_items = [];
    server.session = false;
    await refreshSecretsCopy();
    server.session = true;
    server.failing = 'env_files';
    await refreshSecretsCopy();
    expect((await store.getSecretRows('vault_items')).map((r) => r.id)).toEqual(['a', 'gone']);
  });
});
