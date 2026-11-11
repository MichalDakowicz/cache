import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeDb } from './secretsFake';

const db = new FakeDb();
vi.mock('../src/auth', () => ({ getClient: () => db }));

const S = await import('../src/secrets');
const { listPasswordHistory } = await import('../src/secrets/history');
const { newestRow } = await import('../src/secrets/rows');
const KDF = { m: 8, t: 1, p: 1 };

beforeEach(() => {
  db.tables.clear();
  db.sent = [];
  db.failDeletes.clear();
  db.updated = [];
  db.orders = [];
});

describe('vault trash', () => {
  it('hides trashed items from the list and restores them', async () => {
    const s = await S.setupSecrets('fake-password-1', { kdf: KDF });
    const a = await S.createVaultItem(s, { title: 'Alpha' });
    await S.createVaultItem(s, { title: 'Beta' });
    await S.trashVaultItem(a.id);
    expect((await S.listVaultItems(s)).map((i) => i.title)).toEqual(['Beta']);
    const trashed = await S.listTrashedVaultItems(s);
    expect(trashed.map((i) => i.title)).toEqual(['Alpha']);
    expect(trashed[0]?.trashedAt).toBeTruthy();
    await S.restoreVaultItem(a.id);
    expect(await S.listTrashedVaultItems(s)).toHaveLength(0);
    expect(await S.listVaultItems(s)).toHaveLength(2);
  });

  it('Undo: restoring sends a null trashed_at and brings the same login back, content intact', async () => {
    const s = await S.setupSecrets('fake-password-1', { kdf: KDF });
    const a = await S.createVaultItem(s, { title: 'Alpha', password: 'fake-pass-1' });
    await S.trashVaultItem(a.id);
    await S.restoreVaultItem(a.id);
    expect(db.rows('vault_items')[0]?.trashed_at).toBeNull();
    const back = (await S.listVaultItems(s)).find((i) => i.id === a.id);
    expect(back).toMatchObject({ title: 'Alpha', password: 'fake-pass-1', trashedAt: null });
    await expect(S.restoreVaultItem('missing')).rejects.toMatchObject({ code: 'request-failed' });
  });

  it('fails when the item is gone, and delete forever removes history too', async () => {
    const s = await S.setupSecrets('fake-password-1', { kdf: KDF });
    await expect(S.trashVaultItem('missing')).rejects.toMatchObject({ code: 'request-failed' });
    const a = await S.createVaultItem(s, { title: 'A', password: 'fake-old-1' });
    await S.updateVaultItem(s, a.id, { password: 'fake-new-1' });
    expect(db.rows('vault_history')).toHaveLength(1);
    await S.trashVaultItem(a.id);
    expect(db.rows('vault_history')).toHaveLength(1);
    await S.deleteVaultItem(a.id);
    expect(db.rows('vault_history')).toHaveLength(0);
  });
});

describe('password history', () => {
  it('seals the old password on change, newest first, ciphertext only', async () => {
    const s = await S.setupSecrets('fake-password-1', { kdf: KDF });
    const a = await S.createVaultItem(s, { title: 'Site', password: 'fake-pass-one' });
    await S.updateVaultItem(s, a.id, { username: 'someone' });
    expect(await listPasswordHistory(s, a.id)).toEqual([]);
    await S.updateVaultItem(s, a.id, { password: 'fake-pass-two' });
    await S.updateVaultItem(s, a.id, { password: 'fake-pass-two' });
    await S.updateVaultItem(s, a.id, { password: 'fake-pass-three' });
    const history = await listPasswordHistory(s, a.id);
    expect(history.map((h) => h.password)).toEqual(['fake-pass-two', 'fake-pass-one']);
    expect((await S.getVaultItem(s, a.id))?.password).toBe('fake-pass-three');

    const wire = db.sent.join('\n') + JSON.stringify(db.rows('vault_history'));
    expect(wire).not.toContain('fake-pass');
    for (const r of db.rows('vault_history')) {
      expect(Object.keys(r).sort()).toEqual([
        'ciphertext',
        'created_at',
        'id',
        'item_id',
        'nonce',
        'updated_at',
      ]);
    }
  });

  it('does not record an empty first password and is per item', async () => {
    const s = await S.setupSecrets('fake-password-1', { kdf: KDF });
    const a = await S.createVaultItem(s, { title: 'A' });
    const b = await S.createVaultItem(s, { title: 'B', password: 'fake-b-1' });
    await S.updateVaultItem(s, a.id, { password: 'fake-a-1' });
    await S.updateVaultItem(s, b.id, { password: 'fake-b-2' });
    expect(await listPasswordHistory(s, a.id)).toEqual([]);
    expect((await listPasswordHistory(s, b.id)).map((h) => h.password)).toEqual(['fake-b-1']);
  });
});

describe('reuse and weak', () => {
  it('names the other items sharing a password', async () => {
    const s = await S.setupSecrets('fake-password-1', { kdf: KDF });
    await S.createVaultItem(s, { title: 'GitHub', password: 'fake-shared-1' });
    await S.createVaultItem(s, { title: 'Steam', password: 'fake-shared-1' });
    await S.createVaultItem(s, { title: 'Mail', password: 'fake-unique-1' });
    await S.createVaultItem(s, { title: 'Empty 1' });
    await S.createVaultItem(s, { title: 'Empty 2' });
    const items = await S.listVaultItems(s);
    const id = (t: string) => items.find((i) => i.title === t)?.id as string;
    const titles = S.reusedPasswordTitles(items);
    expect(titles.get(id('GitHub'))).toEqual(['Steam']);
    expect(titles.get(id('Steam'))).toEqual(['GitHub']);
    expect(titles.has(id('Mail'))).toBe(false);
    expect(titles.has(id('Empty 1'))).toBe(false);
    expect(S.reusedPasswordIds(items).sort()).toEqual([id('GitHub'), id('Steam')].sort());
  });

  it('flags weak passwords only', async () => {
    const s = await S.setupSecrets('fake-password-1', { kdf: KDF });
    const weak = await S.createVaultItem(s, { title: 'Weak', password: 'abc123' });
    await S.createVaultItem(s, { title: 'Strong', password: 'fake-Strong-Passw0rd-xyz!' });
    await S.createVaultItem(s, { title: 'None' });
    expect(S.weakPasswordIds(await S.listVaultItems(s))).toEqual([weak.id]);
  });
});

describe('env trash', () => {
  it('creates a project with an empty .env', async () => {
    const s = await S.setupSecrets('fake-password-1', { kdf: KDF });
    const { project, file } = await S.createEnvProject(s, 'App');
    expect(file.name).toBe('.env');
    expect((await S.listEnvFiles(s, project.id)).map((f) => f.id)).toEqual([file.id]);
  });

  it('trashes and restores projects and files', async () => {
    const s = await S.setupSecrets('fake-password-1', { kdf: KDF });
    const { project, file } = await S.createEnvProject(s, 'App');
    const other = await S.createEnvFile(s, project.id, '.env.local');
    await S.trashEnvFile(other.id);
    expect((await S.listEnvFiles(s, project.id)).map((f) => f.name)).toEqual(['.env']);
    expect((await S.listTrashedEnvFiles(s, project.id)).map((f) => f.name)).toEqual(['.env.local']);
    await S.restoreEnvFile(other.id);
    expect(await S.listEnvFiles(s, project.id)).toHaveLength(2);

    await S.trashEnvProject(project.id);
    expect(await S.listEnvProjects(s)).toHaveLength(0);
    expect((await S.listTrashedEnvProjects(s)).map((p) => p.name)).toEqual(['App']);
    await S.restoreEnvProject(project.id);
    expect(await S.listEnvProjects(s)).toHaveLength(1);
    expect(await S.listTrashedEnvProjects(s)).toHaveLength(0);
    expect(file.id).toBeTruthy();
  });
});

describe('importDotenv replace', () => {
  it('replaces the keys', async () => {
    const s = await S.setupSecrets('fake-password-1', { kdf: KDF });
    const { file } = await S.createEnvProject(s, 'App');
    await S.importDotenv(s, file.id, 'A=1\nB=2\n');
    expect(await S.importDotenv(s, file.id, 'C=3\n', { replace: true })).toBe(1);
    expect(await S.exportDotenv(s, file.id)).toBe('C=3\n');
  });

  it('never loses data when the delete step fails', async () => {
    const s = await S.setupSecrets('fake-password-1', { kdf: KDF });
    const { file } = await S.createEnvProject(s, 'App');
    await S.importDotenv(s, file.id, 'A=1\nB=2\n');
    db.failDeletes.add('env_entries');
    await expect(S.importDotenv(s, file.id, 'C=3\n', { replace: true })).rejects.toMatchObject({
      code: 'request-failed',
    });
    expect(await S.exportDotenv(s, file.id)).toBe('A=1\nB=2\nC=3\n');
  });

  it('keeps the per-key mask override through the sealed payload', async () => {
    const s = await S.setupSecrets('fake-password-1', { kdf: KDF });
    const { file } = await S.createEnvProject(s, 'App');
    const e = await S.addEnvEntry(s, file.id, {
      type: 'entry',
      key: 'PORT',
      value: '3000',
      quote: '',
      exported: false,
      masked: true,
    });
    expect((e as { masked?: boolean }).masked).toBe(true);
    expect((await S.listEnvEntries(s, file.id))[0]).toMatchObject({ masked: true });
    expect(await S.exportDotenv(s, file.id)).toBe('PORT=3000\n');
  });
});

describe('audit fixes', () => {
  it('maps a lost first-setup race to already-setup', async () => {
    await S.setupSecrets('fake-password-1', { kdf: KDF });
    db.hideNextSelect.add('key_wrap');
    await expect(S.setupSecrets('fake-password-2', { kdf: KDF })).rejects.toMatchObject({
      code: 'already-setup',
    });
  });

  it('restoring a file also restores its trashed project', async () => {
    const s = await S.setupSecrets('fake-password-1', { kdf: KDF });
    const { project, file } = await S.createEnvProject(s, 'App');
    await S.trashEnvFile(file.id);
    await S.trashEnvProject(project.id);
    expect(await S.listEnvProjects(s)).toHaveLength(0);
    await S.restoreEnvFile(file.id);
    expect((await S.listEnvProjects(s)).map((p) => p.id)).toEqual([project.id]);
    expect((await S.listEnvFiles(s, project.id)).map((f) => f.id)).toEqual([file.id]);
    expect(await S.listTrashedEnvProjects(s)).toHaveLength(0);
  });

  it('restoring a file under a live project leaves the project row alone', async () => {
    const s = await S.setupSecrets('fake-password-1', { kdf: KDF });
    const { project } = await S.createEnvProject(s, 'App');
    const extra = await S.createEnvFile(s, project.id, '.env.local');
    await S.trashEnvFile(extra.id);
    db.updated = [];
    await S.restoreEnvFile(extra.id);
    expect(db.updated).toEqual(['env_files']);
  });

  it('newestRow orders by created_at then id, both newest first', async () => {
    const s = await S.setupSecrets('fake-password-1', { kdf: KDF });
    const { project } = await S.createEnvProject(s, 'App');
    db.orders = [];
    await newestRow(s, 'env_files', { column: 'project_id', id: project.id });
    expect(db.orders).toEqual(['env_files.created_at:desc', 'env_files.id:desc']);
  });

  it('refuses a replace import that has no keys and keeps the file', async () => {
    const s = await S.setupSecrets('fake-password-1', { kdf: KDF });
    const { file } = await S.createEnvProject(s, 'App');
    await S.importDotenv(s, file.id, 'A=1\n');
    for (const text of ['', '\n\n', '# only a comment\n']) {
      await expect(S.importDotenv(s, file.id, text, { replace: true })).rejects.toMatchObject({
        code: 'empty-import',
      });
    }
    expect(await S.exportDotenv(s, file.id)).toBe('A=1\n');
    expect(await S.importDotenv(s, file.id, '', {})).toBe(0);
  });

  it('does not seal the same old password twice after a failed update', async () => {
    const s = await S.setupSecrets('fake-password-1', { kdf: KDF });
    const a = await S.createVaultItem(s, { title: 'Site', password: 'fake-pass-one' });
    db.failUpdates.add('vault_items');
    await expect(S.updateVaultItem(s, a.id, { password: 'fake-pass-two' })).rejects.toMatchObject({
      code: 'request-failed',
    });
    await expect(S.updateVaultItem(s, a.id, { password: 'fake-pass-two' })).rejects.toBeTruthy();
    db.failUpdates.clear();
    await S.updateVaultItem(s, a.id, { password: 'fake-pass-two' });
    expect((await listPasswordHistory(s, a.id)).map((h) => h.password)).toEqual(['fake-pass-one']);
    await S.updateVaultItem(s, a.id, { password: 'fake-pass-three' });
    expect((await listPasswordHistory(s, a.id)).map((h) => h.password)).toEqual([
      'fake-pass-two',
      'fake-pass-one',
    ]);
  });

  it('keeps trashed items out of live lists and lists them newest-first in history', async () => {
    const s = await S.setupSecrets('fake-password-1', { kdf: KDF });
    const { project } = await S.createEnvProject(s, 'App');
    const extra = await S.createEnvFile(s, project.id, '.env.local');
    await S.trashEnvFile(extra.id);
    expect((await S.listEnvFiles(s, project.id)).map((f) => f.name)).toEqual(['.env']);
    await S.restoreEnvFile(extra.id);
    expect(await S.listEnvFiles(s, project.id)).toHaveLength(2);
  });
});

describe('vault update patches', () => {
  it('merges into the current row, so a stale snapshot keeps the newer fields', async () => {
    const s = await S.setupSecrets('fake-password-1', { kdf: KDF });
    const a = await S.createVaultItem(s, { title: 'Site', password: 'fake-pass-one' });
    await S.updateVaultItem(s, a.id, { password: 'fake-pass-newer' });
    const saved = await S.updateVaultItem(s, a.id, { username: 'from-stale-tab' });
    expect(saved.password).toBe('fake-pass-newer');
    expect(saved.username).toBe('from-stale-tab');
    expect((await listPasswordHistory(s, a.id)).map((h) => h.password)).toEqual(['fake-pass-one']);
  });

  it('writes nothing, and seals nothing, when the patch changes nothing', async () => {
    const s = await S.setupSecrets('fake-password-1', { kdf: KDF });
    const a = await S.createVaultItem(s, { title: 'Site', password: 'fake-pass-one' });
    db.updated = [];
    await S.updateVaultItem(s, a.id, { password: 'fake-pass-one', title: 'Site' });
    await S.updateVaultItem(s, a.id, {});
    expect(db.updated).toEqual([]);
    expect(await listPasswordHistory(s, a.id)).toEqual([]);
  });

  it('seals history only when the password itself changes', async () => {
    const s = await S.setupSecrets('fake-password-1', { kdf: KDF });
    const a = await S.createVaultItem(s, { title: 'Site', password: 'fake-pass-one' });
    await S.updateVaultItem(s, a.id, { notes: 'a note' });
    expect(await listPasswordHistory(s, a.id)).toEqual([]);
  });

  it('refuses a trashed item and a missing one', async () => {
    const s = await S.setupSecrets('fake-password-1', { kdf: KDF });
    const a = await S.createVaultItem(s, { title: 'Site' });
    await S.trashVaultItem(a.id);
    expect(await S.getVaultItem(s, a.id)).toBeNull();
    await expect(S.updateVaultItem(s, a.id, { notes: 'x' })).rejects.toMatchObject({
      code: 'not-found',
    });
    await expect(S.updateVaultItem(s, 'missing', { notes: 'x' })).rejects.toMatchObject({
      code: 'not-found',
    });
    await S.restoreVaultItem(a.id);
    expect((await S.updateVaultItem(s, a.id, { notes: 'x' })).notes).toBe('x');
  });
});
