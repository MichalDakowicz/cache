import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeDb } from './secretsFake';

const db = new FakeDb();
vi.mock('../src/auth', () => ({ getClient: () => db }));

const S = await import('../src/secrets');
const KDF = { m: 8, t: 1, p: 1 };

beforeEach(() => {
  db.tables.clear();
  db.sent = [];
});

describe('key flow', () => {
  it('sets up, unlocks, changes password and locks', async () => {
    expect(await S.isSecretsSetUp()).toBe(false);
    await expect(S.unlockSecrets('pw')).rejects.toMatchObject({ code: 'not-setup' });
    const first = await S.setupSecrets('pw-one', { kdf: KDF });
    await expect(S.setupSecrets('x', { kdf: KDF })).rejects.toMatchObject({
      code: 'already-setup',
    });
    const item = await S.createVaultItem(first, { title: 'Mail', password: 'hunter2' });
    expect(db.rows('key_wrap')).toHaveLength(1);

    await expect(S.unlockSecrets('nope')).rejects.toMatchObject({ code: 'wrong-password' });
    const before = JSON.stringify(db.rows('vault_items'));
    await S.changePassword('pw-one', 'pw-two', { kdf: KDF });
    expect(JSON.stringify(db.rows('vault_items'))).toBe(before);
    await expect(S.changePassword('bad', 'x', { kdf: KDF })).rejects.toMatchObject({
      code: 'wrong-password',
    });
    await expect(S.unlockSecrets('pw-one')).rejects.toMatchObject({ code: 'wrong-password' });

    const second = await S.unlockSecrets('pw-two');
    expect((await S.getVaultItem(second, item.id))?.password).toBe('hunter2');
    second.lock();
    expect(second.locked).toBe(true);
    await expect(S.listVaultItems(second)).rejects.toMatchObject({ code: 'locked' });
  });
});

describe('vault', () => {
  it('does CRUD and sends ciphertext only', async () => {
    const s = await S.setupSecrets('pw', { kdf: KDF });
    const a = await S.createVaultItem(s, {
      title: 'Bank-Title-Xyz',
      username: 'alice-user-xyz',
      password: 'p4ss-w0rd-xyz',
      url: 'https://bank-xyz.example',
      notes: 'secret-note-xyz',
      totp: 'JBSWY3DPEHPK3PXP',
    });
    await S.createVaultItem(s, { title: 'Aardvark', password: 'p4ss-w0rd-xyz' });
    const updated = await S.updateVaultItem(s, a.id, { username: 'bob-user-xyz' });
    expect(updated.username).toBe('bob-user-xyz');
    expect(updated.title).toBe('Bank-Title-Xyz');

    const list = await S.listVaultItems(s);
    expect(list.map((i) => i.title)).toEqual(['Aardvark', 'Bank-Title-Xyz']);
    expect(S.reusedPasswordIds(list)).toHaveLength(2);

    const wire = db.sent.join('\n') + JSON.stringify(db.rows('vault_items'));
    for (const plain of [
      'Bank-Title',
      'alice-user',
      'p4ss-w0rd',
      'bank-xyz',
      'secret-note',
      'JBSWY3',
      'bob-user',
    ]) {
      expect(wire).not.toContain(plain);
    }
    for (const r of db.rows('vault_items')) {
      expect(Object.keys(r).sort()).toEqual([
        'ciphertext',
        'created_at',
        'id',
        'nonce',
        'updated_at',
      ]);
      expect(r.ciphertext).toMatch(/^\\x[0-9a-f]+$/);
    }
    await S.deleteVaultItem(a.id);
    expect(await S.getVaultItem(s, a.id)).toBeNull();
  });
});

describe('envs', () => {
  const text = '# db\nexport DB_URL="postgres://u:p@h/db" # prod\n\nTOKEN=abc123\n';

  it('keeps names and values encrypted, preserves order and comments', async () => {
    const s = await S.setupSecrets('pw', { kdf: KDF });
    const proj = await S.createEnvProject(s, 'ProjName-Xyz');
    const file = await S.createEnvFile(s, proj.id, '.env.production-xyz');
    expect(await S.importDotenv(s, file.id, text)).toBe(5 - 1);
    const added = await S.addEnvEntry(s, file.id, {
      type: 'entry',
      key: 'EXTRA_KEY_XYZ',
      value: 'v',
      quote: '',
      exported: false,
    });
    expect(added.pos).toBe(4);
    expect(await S.exportDotenv(s, file.id)).toBe(text + 'EXTRA_KEY_XYZ=v\n');

    const wire = db.sent.join('\n');
    for (const plain of [
      'ProjName',
      'env.production',
      'DB_URL',
      'postgres',
      'abc123',
      'EXTRA_KEY',
    ]) {
      expect(wire).not.toContain(plain);
    }
    expect((await S.listEnvProjects(s))[0]?.name).toBe('ProjName-Xyz');
    expect(await S.listEnvFiles(s, proj.id)).toHaveLength(1);

    await S.updateEnvEntry(s, added.id, { ...added, value: 'w' } as never);
    expect((await S.exportDotenv(s, file.id)).endsWith('EXTRA_KEY_XYZ=w\n')).toBe(true);
    await S.importDotenv(s, file.id, 'A=1\n', { replace: true });
    expect(await S.exportDotenv(s, file.id)).toBe('A=1\n');
    await S.deleteEnvProject(proj.id);
    expect(db.rows('env_entries')).toHaveLength(0);
  });
});

describe('dotenv', () => {
  it('round-trips comments, blanks, quotes and export', () => {
    const text = '# top\n\nexport A=1\nB="two words" # why\nC=\'raw $x\'\nD="line1\\nline2"\nE=\n';
    const lines = S.parseDotenv(text);
    expect(S.serializeDotenv(lines)).toBe(text);
    expect(lines[2]).toMatchObject({ key: 'A', exported: true, value: '1' });
    expect(lines[3]).toMatchObject({ key: 'B', value: 'two words', comment: 'why', quote: '"' });
  });
  it('reads multi-line quoted values and CRLF', () => {
    const lines = S.parseDotenv('K="a\r\nb"\r\nZ=1\r\n');
    expect(lines[0]).toMatchObject({ key: 'K', value: 'a\nb' });
    expect(lines).toHaveLength(2);
  });
  it('quotes values that need it', () => {
    const out = S.serializeDotenv([
      { type: 'entry', key: 'A', value: 'x y#z', quote: '', exported: false },
    ]);
    expect(S.parseDotenv(out)[0]).toMatchObject({ value: 'x y#z' });
  });
  it('is stable when parsed twice', () => {
    const once = S.serializeDotenv(S.parseDotenv('  A = 1  # c\nbad line\n'));
    expect(S.serializeDotenv(S.parseDotenv(once))).toBe(once);
  });
});

describe('diff and check', () => {
  it('diffs two envs', () => {
    const a = S.parseDotenv('A=1\nB=2\nC=3\n');
    const b = S.parseDotenv('A=1\nB=9\nD=4\n');
    expect(S.diffEnv(a, b)).toEqual({
      added: ['D'],
      removed: ['C'],
      changed: [{ key: 'B', from: '2', to: '9' }],
    });
  });
  it('reports missing, extra and empty keys against an example', () => {
    expect(S.checkAgainstExample('A=1\nX=\nZ=3\n', 'A=\nB=\nX=\n')).toEqual({
      missing: ['B'],
      extra: ['Z'],
      empty: ['X'],
    });
  });
});

describe('generator', () => {
  it('chars: honours length, classes, lookalikes and reports bits', () => {
    const g = S.generatePassword({
      mode: 'chars',
      length: 20,
      numbers: true,
      symbols: true,
      avoidLookalikes: true,
    });
    expect(g.value).toHaveLength(20);
    expect(g.value).toMatch(/[a-z]/);
    expect(g.value).toMatch(/[A-Z]/);
    expect(g.value).toMatch(/[2-9]/);
    expect(g.value).toMatch(/[^a-zA-Z0-9]/);
    expect(g.value).not.toMatch(/[O0oIl1|]/);
    expect(g.bits).toBeGreaterThan(110);
    const plain = S.generatePassword({ mode: 'chars', length: 10 });
    expect(plain.bits).toBeCloseTo(10 * Math.log2(52), 5);
    expect(plain.value).toMatch(/^[a-zA-Z]{10}$/);
  });
  it('words and pin', async () => {
    const { WORDLIST } = await import('../src/secrets/wordlist');
    expect(WORDLIST.length).toBeGreaterThanOrEqual(256);
    expect(new Set(WORDLIST).size).toBe(WORDLIST.length);
    const w = S.generatePassword({ mode: 'words', length: 5 });
    expect(w.value.split('-')).toHaveLength(5);
    expect(w.bits).toBeCloseTo(5 * Math.log2(WORDLIST.length), 5);
    const pin = S.generatePassword({ mode: 'pin', length: 6 });
    expect(pin.value).toMatch(/^\d{6}$/);
    expect(pin.bits).toBeCloseTo(6 * Math.log2(10), 5);
  });
  it('is not constant', () => {
    const set = new Set(
      Array.from({ length: 20 }, () => S.generatePassword({ mode: 'chars', length: 16 }).value),
    );
    expect(set.size).toBe(20);
  });
});

describe('totp (RFC 6238 SHA1 vectors)', () => {
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
  const vectors: [number, string][] = [
    [59, '94287082'],
    [1111111109, '07081804'],
    [1111111111, '14050471'],
    [1234567890, '89005924'],
    [2000000000, '69279037'],
    [20000000000, '65353130'],
  ];
  it.each(vectors)('t=%i -> %s', async (t, code) => {
    expect(await S.totpCode(secret, t * 1000, { digits: 8 })).toBe(code);
  });
  it('defaults to 6 digits and reads otpauth uris', async () => {
    expect(await S.totpCode(secret, 59000)).toBe('287082');
    const uri = `otpauth://totp/x?secret=${secret}&digits=8`;
    expect(await S.totpCode(uri, 59000)).toBe('94287082');
    expect(S.totpSecondsLeft(59000)).toBe(1);
  });
});
