import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeDb } from './secretsFake';

const db = new FakeDb();
vi.mock('../src/auth', () => ({ getClient: () => db }));

const S = await import('../src/secrets');
const { createMemoryStore } = await import('../src/sync/memoryStore');
const { openIdbStore } = await import('../src/sync/idbStore');
const KDF = { m: 8, t: 1, p: 1 };

const PLAIN = ['Bank-Title-Zq', 'p4ss-w0rd-zq', 'alice-user-zq', 'API_KEY_ZQ', 'value-zq-123'];
const TABLES = [
  'vault_items',
  'vault_history',
  'env_projects',
  'env_files',
  'env_entries',
] as const;

let n = 0;
const stores = [
  ['memory', async () => createMemoryStore()],
  ['IndexedDB', async () => openIdbStore(`cache-secrets-${++n}`)],
] as const;

describe.each(stores)('secret copy on the %s store', (_name, make) => {
  let store: Awaited<ReturnType<typeof make>>;

  beforeEach(async () => {
    db.tables.clear();
    db.offline = false;
    store = await make();
    S.setSecretsCopyProvider(async () => store);
  });

  it('mirrors what it reads and serves it back when the server cannot be reached', async () => {
    const s = await S.setupSecrets('pw', { kdf: KDF });
    await S.createVaultItem(s, { title: PLAIN[0]!, password: PLAIN[1]!, username: PLAIN[2]! });
    await S.createVaultItem(s, { title: 'Aardvark' });
    const online = await S.listVaultItems(s);

    db.offline = true;
    const offline = await S.listVaultItems(s);
    expect(offline).toEqual(online);
    expect(offline.map((i) => i.title)).toEqual(['Aardvark', PLAIN[0]]);
    expect((await S.getVaultItem(s, online[1]!.id))?.password).toBe(PLAIN[1]);
  });

  it('keeps live and trashed lists apart and follows deletions', async () => {
    const s = await S.setupSecrets('pw', { kdf: KDF });
    const a = await S.createVaultItem(s, { title: 'A' });
    const b = await S.createVaultItem(s, { title: 'B' });
    await S.trashVaultItem(b.id);
    await S.listVaultItems(s);
    await S.listTrashedVaultItems(s);
    db.offline = true;
    expect((await S.listVaultItems(s)).map((i) => i.id)).toEqual([a.id]);
    expect((await S.listTrashedVaultItems(s)).map((i) => i.id)).toEqual([b.id]);

    db.offline = false;
    await S.deleteVaultItem(a.id);
    await S.listVaultItems(s);
    db.offline = true;
    expect(await S.listVaultItems(s)).toEqual([]);
  });

  it('reads the env tree and password history offline, filtered by parent', async () => {
    const s = await S.setupSecrets('pw', { kdf: KDF });
    const { project, file } = await S.createEnvProject(s, 'proj');
    const other = await S.createEnvFile(s, project.id, '.env.local');
    await S.addEnvEntry(s, file.id, {
      type: 'entry',
      key: PLAIN[3]!,
      value: PLAIN[4]!,
      quote: '',
      exported: false,
    });
    await S.addEnvEntry(s, other.id, {
      type: 'entry',
      key: 'OTHER',
      value: 'x',
      quote: '',
      exported: false,
    });
    const item = await S.createVaultItem(s, { title: 'T', password: 'one' });
    await S.updateVaultItem(s, item.id, { password: 'two' });
    await S.listEnvProjects(s);
    await S.listEnvFiles(s, project.id);
    await S.listEnvEntries(s, file.id);
    await S.listEnvEntries(s, other.id);
    await S.listPasswordHistory(s, item.id);

    db.offline = true;
    expect((await S.listEnvProjects(s)).map((p) => p.name)).toEqual(['proj']);
    expect((await S.listEnvFiles(s, project.id)).map((f) => f.name).sort()).toEqual([
      '.env',
      '.env.local',
    ]);
    const entries = await S.listEnvEntries(s, file.id);
    expect(entries).toHaveLength(1);
    expect(JSON.stringify(entries)).toContain(PLAIN[4]!);
    expect((await S.listPasswordHistory(s, item.id)).map((v) => v.password)).toEqual(['one']);
  });

  it('fails as before for a list this device never read, and for edits', async () => {
    const s = await S.setupSecrets('pw', { kdf: KDF });
    db.offline = true;
    await expect(S.listVaultItems(s)).rejects.toMatchObject({ code: 'request-failed' });
    await expect(S.createVaultItem(s, { title: 'x' })).rejects.toMatchObject({
      code: 'request-failed',
    });
  });

  it('stores ciphertext fields only, never a plaintext value or key', async () => {
    const s = await S.setupSecrets('pw', { kdf: KDF });
    const item = await S.createVaultItem(s, {
      title: PLAIN[0]!,
      password: PLAIN[1]!,
      username: PLAIN[2]!,
    });
    await S.updateVaultItem(s, item.id, { password: 'changed-zq' });
    const { project, file } = await S.createEnvProject(s, 'proj-zq');
    await S.addEnvEntry(s, file.id, {
      type: 'entry',
      key: PLAIN[3]!,
      value: PLAIN[4]!,
      quote: '',
      exported: false,
    });
    await S.listVaultItems(s);
    await S.listPasswordHistory(s, item.id);
    await S.listEnvProjects(s);
    await S.listEnvFiles(s, project.id);
    await S.listEnvEntries(s, file.id);

    const allowed = new Set([
      'table',
      'id',
      'ciphertext',
      'nonce',
      'created_at',
      'updated_at',
      'trashed_at',
      'item_id',
      'project_id',
      'file_id',
    ]);
    let stored = 0;
    for (const table of TABLES) {
      for (const row of await store.getSecretRows(table)) {
        stored += 1;
        expect(Object.keys(row).filter((k) => !allowed.has(k))).toEqual([]);
        expect(row.ciphertext).toMatch(/^\\x[0-9a-f]+$/);
      }
    }
    expect(stored).toBe(5);
    const dump = JSON.stringify([
      await Promise.all(TABLES.map((t) => store.getSecretRows(t))),
      await store.getKeyWrap(),
    ]);
    for (const word of [...PLAIN, 'changed-zq', 'proj-zq', 'pw']) expect(dump).not.toContain(word);
  });

  it('does not trust a Trash read earlier once a row left the live list unseen', async () => {
    const s = await S.setupSecrets('pw', { kdf: KDF });
    const a = await S.createVaultItem(s, { title: 'A' });
    const b = await S.createVaultItem(s, { title: 'B' });
    await S.trashVaultItem(b.id);
    await S.listVaultItems(s);
    await S.listTrashedVaultItems(s);
    // another device trashes A; this one only learns it from the next live read
    db.rows('vault_items').find((r) => r.id === a.id)!.trashed_at = new Date().toISOString();
    await S.listVaultItems(s);

    db.offline = true;
    await expect(S.listTrashedVaultItems(s)).rejects.toMatchObject({ code: 'request-failed' });
    db.offline = false;
    await S.listTrashedVaultItems(s);
    db.offline = true;
    expect((await S.listTrashedVaultItems(s)).map((i) => i.id).sort()).toEqual([a.id, b.id].sort());
  });

  it('keeps the newest ciphertext of what this device wrote, for edits, trash and restore', async () => {
    const s = await S.setupSecrets('pw', { kdf: KDF });
    const item = await S.createVaultItem(s, { title: 'Before' });
    await S.listVaultItems(s);
    await S.listTrashedVaultItems(s);

    await S.updateVaultItem(s, item.id, { title: 'After' });
    db.offline = true;
    expect((await S.listVaultItems(s)).map((i) => i.title)).toEqual(['After']);

    db.offline = false;
    await S.trashVaultItem(item.id);
    db.offline = true;
    expect(await S.listVaultItems(s)).toEqual([]);
    expect((await S.listTrashedVaultItems(s)).map((i) => i.title)).toEqual(['After']);

    db.offline = false;
    await S.restoreVaultItem(item.id);
    db.offline = true;
    expect((await S.listVaultItems(s)).map((i) => i.title)).toEqual(['After']);
    expect(await S.listTrashedVaultItems(s)).toEqual([]);
  });

  const counts = async () =>
    Object.fromEntries(
      await Promise.all(TABLES.map(async (t) => [t, (await store.getSecretRows(t)).length])),
    );

  it('deleting a vault item for good removes it and its history from the copy', async () => {
    const s = await S.setupSecrets('pw', { kdf: KDF });
    const item = await S.createVaultItem(s, { title: 'A', password: 'one' });
    const keep = await S.createVaultItem(s, { title: 'B', password: 'one' });
    await S.updateVaultItem(s, item.id, { password: 'two' });
    await S.updateVaultItem(s, keep.id, { password: 'two' });
    await S.listVaultItems(s);
    await S.listPasswordHistory(s, item.id);
    await S.listPasswordHistory(s, keep.id);
    expect(await counts()).toMatchObject({ vault_items: 2, vault_history: 2 });

    await S.deleteVaultItem(item.id);
    expect(await counts()).toMatchObject({ vault_items: 1, vault_history: 1 });
    expect((await store.getSecretRows('vault_items'))[0]!.id).toBe(keep.id);
  });

  it('deleting an env project, file or key removes it and what is under it from the copy', async () => {
    const s = await S.setupSecrets('pw', { kdf: KDF });
    const entry = { type: 'entry', key: 'K', value: 'v', quote: '', exported: false } as const;
    const { project, file } = await S.createEnvProject(s, 'proj');
    const other = await S.createEnvFile(s, project.id, '.env.local');
    await S.addEnvEntry(s, file.id, entry);
    await S.addEnvEntry(s, file.id, entry);
    const last = await S.addEnvEntry(s, other.id, entry);
    await S.listEnvProjects(s);
    await S.listEnvFiles(s, project.id);
    await S.listEnvEntries(s, file.id);
    await S.listEnvEntries(s, other.id);
    expect(await counts()).toMatchObject({ env_projects: 1, env_files: 2, env_entries: 3 });

    await S.deleteEnvEntry(last.id);
    expect(await counts()).toMatchObject({ env_entries: 2 });
    await S.deleteEnvFile(file.id);
    expect(await counts()).toMatchObject({ env_projects: 1, env_files: 1, env_entries: 0 });
    await S.deleteEnvProject(project.id);
    expect(await counts()).toMatchObject({ env_projects: 0, env_files: 0, env_entries: 0 });
  });

  it('a failed delete leaves the copy alone', async () => {
    const s = await S.setupSecrets('pw', { kdf: KDF });
    const item = await S.createVaultItem(s, { title: 'A' });
    db.offline = true;
    await expect(S.deleteVaultItem(item.id)).rejects.toBeDefined();
    expect(await counts()).toMatchObject({ vault_items: 1 });
  });

  it('a wipe leaves no secret rows and no wrapped key', async () => {
    const s = await S.setupSecrets('pw', { kdf: KDF });
    await S.createVaultItem(s, { title: 'A' });
    await S.listVaultItems(s);
    expect(await store.getKeyWrap()).not.toBeNull();
    expect(await store.getSecretRows('vault_items')).toHaveLength(1);

    await store.wipe();
    expect(await store.getKeyWrap()).toBeNull();
    for (const t of TABLES) expect(await store.getSecretRows(t)).toEqual([]);
    db.offline = true;
    await expect(S.listVaultItems(s)).rejects.toMatchObject({ code: 'request-failed' });
  });

  it('writes nothing while there is no copy', async () => {
    S.setSecretsCopyProvider(async () => null);
    const s = await S.setupSecrets('pw', { kdf: KDF });
    await S.listVaultItems(s);
    expect(await store.getKeyWrap()).toBeNull();
    expect(await store.getSecretRows('vault_items')).toEqual([]);
  });
});

describe('wrapped key copy', () => {
  let store: ReturnType<typeof createMemoryStore>;

  beforeEach(() => {
    db.tables.clear();
    db.offline = false;
    store = createMemoryStore();
    S.setSecretsCopyProvider(async () => store);
  });

  it('keeps the server row as it is and opens the secrets offline from it', async () => {
    const first = await S.setupSecrets('pw', { kdf: KDF });
    const item = await S.createVaultItem(first, { title: 'A', password: 'hunter2' });
    await S.listVaultItems(first);
    const row = db.rows('key_wrap')[0]!;
    expect(await store.getKeyWrap()).toEqual({
      wrapped_key: row.wrapped_key,
      nonce: row.nonce,
      kdf_salt: row.kdf_salt,
      kdf_params: row.kdf_params,
    });

    db.offline = true;
    expect(await S.isSecretsSetUp()).toBe(true);
    await expect(S.unlockSecrets('nope')).rejects.toMatchObject({ code: 'wrong-password' });
    const second = await S.unlockSecrets('pw');
    expect((await S.getVaultItem(second, item.id))?.password).toBe('hunter2');
  });

  it('cannot unlock offline when the key was never read here', async () => {
    await S.setupSecrets('pw', { kdf: KDF });
    await store.wipe();
    db.offline = true;
    await expect(S.unlockSecrets('pw')).rejects.toMatchObject({ code: 'request-failed' });
  });

  it('follows a password change made here, and a refresh picks up one made elsewhere', async () => {
    await S.setupSecrets('one', { kdf: KDF });
    await S.changePassword('one', 'two', { kdf: KDF });
    db.offline = true;
    await expect(S.unlockSecrets('one')).rejects.toMatchObject({ code: 'wrong-password' });
    await expect(S.unlockSecrets('two')).resolves.toBeDefined();

    // a device that kept the old wrap learns of the change when it next reads online
    db.offline = false;
    const behind = createMemoryStore();
    await behind.setKeyWrap({ ...(await store.getKeyWrap())!, kdf_salt: '\\x00' });
    S.setSecretsCopyProvider(async () => behind);
    await S.refreshKeyWrap();
    expect(await behind.getKeyWrap()).toEqual(await store.getKeyWrap());
  });
});

describe('local password check', () => {
  const map = new Map<string, string>();
  const storage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
  const T = 1_000_000;

  beforeEach(async () => {
    db.tables.clear();
    db.offline = false;
    map.clear();
    const store = createMemoryStore();
    S.setSecretsCopyProvider(async () => store);
    await S.setupSecrets('right', { kdf: KDF });
  });

  it('accepts the password and refuses a wrong one', async () => {
    expect(await S.checkPasswordLocally('right', storage, T)).toBe('ok');
    expect(await S.checkPasswordLocally('wrong', storage, T)).toBe('wrong-password');
  });

  it('says it cannot tell when no wrapped key is kept', async () => {
    S.setSecretsCopyProvider(async () => createMemoryStore());
    expect(await S.checkPasswordLocally('right', storage, T)).toBe('unreachable');
  });

  it('makes the owner wait after five misses, across reloads, then forgives', async () => {
    for (let i = 1; i <= 4; i++) {
      expect(await S.checkPasswordLocally('wrong', storage, T)).toBe('wrong-password');
    }
    expect(await S.checkPasswordLocally('wrong', storage, T)).toBe('rate-limited');
    // the right password does not get in while waiting; the counters live in storage, not memory
    expect(await S.checkPasswordLocally('right', storage, T + 30_000)).toBe('rate-limited');
    expect(await S.checkPasswordLocally('right', storage, T + 60_001)).toBe('ok');
    expect(map.size).toBe(0);
  });

  it('keeps only counts and a time, never password material', async () => {
    await S.checkPasswordLocally('wrong-secret-abc', storage, T);
    const saved = [...map.values()].join('');
    expect(Object.keys(JSON.parse(saved)).sort()).toEqual(['fails', 'strikes', 'until']);
    expect(saved).not.toContain('wrong-secret-abc');
  });

  it('counts misses until a success clears them', async () => {
    for (let i = 0; i < 3; i++) await S.checkPasswordLocally('wrong', storage, T);
    expect(await S.checkPasswordLocally('right', storage, T)).toBe('ok');
    for (let i = 0; i < 4; i++) {
      expect(await S.checkPasswordLocally('wrong', storage, T)).toBe('wrong-password');
    }
  });

  it('asks the server when it can be reached and the device only when it cannot', async () => {
    const client = {
      auth: {
        getSession: vi.fn(async () => {
          throw new TypeError('failed to fetch');
        }),
      },
    };
    const asClient = client as never;
    expect(await S.confirmPasswordOrLocal(asClient, 'right', storage, false)).toEqual({
      result: 'ok',
      local: true,
    });
    expect(client.auth.getSession).toHaveBeenCalledTimes(1);
    expect(await S.confirmPasswordOrLocal(asClient, 'wrong', storage, true)).toEqual({
      result: 'wrong-password',
      local: true,
    });
    expect(client.auth.getSession).toHaveBeenCalledTimes(1);
  });

  it('does not fall back to the device when the session is missing', async () => {
    const client = { auth: { getSession: vi.fn(async () => ({ data: { session: null } })) } };
    // the right password is kept locally, yet a missing session is not a network problem
    expect(await S.confirmPasswordOrLocal(client as never, 'right', storage, false)).toEqual({
      result: 'unreachable',
      local: false,
    });
  });

  it('waits 1, 5, 15, then 60 minutes after each run of five misses, and a hit resets it', async () => {
    let t = T;
    for (const wait of [60_000, 300_000, 900_000, 3_600_000, 3_600_000]) {
      for (let i = 1; i <= 4; i++) {
        expect(await S.checkPasswordLocally('wrong', storage, t)).toBe('wrong-password');
      }
      expect(await S.checkPasswordLocally('wrong', storage, t)).toBe('rate-limited');
      expect(await S.checkPasswordLocally('right', storage, t + wait - 1)).toBe('rate-limited');
      t += wait;
    }
    expect(await S.checkPasswordLocally('right', storage, t)).toBe('ok');
    expect(map.size).toBe(0);
    for (let i = 1; i <= 5; i++) await S.checkPasswordLocally('wrong', storage, t);
    expect(await S.checkPasswordLocally('right', storage, t + 59_999)).toBe('rate-limited');
    expect(await S.checkPasswordLocally('right', storage, t + 60_000)).toBe('ok');
  });
});

const T0 = 2_000_000;

describe('a password changed on another device', () => {
  const map = new Map<string, string>();
  const storage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };

  it('is not known offline until the wrapped key is refreshed: the old password still passes', async () => {
    db.tables.clear();
    db.offline = false;
    map.clear();
    const thisDevice = createMemoryStore();
    S.setSecretsCopyProvider(async () => thisDevice);
    await S.setupSecrets('old', { kdf: KDF });

    const otherDevice = createMemoryStore();
    S.setSecretsCopyProvider(async () => otherDevice);
    await S.changePassword('old', 'new', { kdf: KDF });

    S.setSecretsCopyProvider(async () => thisDevice);
    expect(await S.checkPasswordLocally('old', storage, T0)).toBe('ok');
    expect(await S.checkPasswordLocally('new', storage, T0)).toBe('wrong-password');

    await S.refreshKeyWrap();
    expect(await S.checkPasswordLocally('new', storage, T0)).toBe('ok');
    expect(await S.checkPasswordLocally('old', storage, T0)).toBe('wrong-password');
  });
});
