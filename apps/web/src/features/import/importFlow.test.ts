import { describe, expect, it, vi } from 'vitest';
import type { CheckedLogin, SecretSession, VaultItem } from '@cache/core';
import { MAX_IMPORT_BYTES, readImportFile, runImport } from './importFlow';

const session = {} as SecretSession;
const CSV = 'name,url,username,password\nMail,https://qa.example.test,u,fake-pass-1\n';
const file = (text: string, name = 'passwords.csv', size = text.length) => ({
  name,
  size,
  text: () => Promise.resolve(text),
});
const known = (over: Partial<VaultItem> = {}): VaultItem => ({
  id: 'k',
  title: 'Mail',
  username: 'u',
  password: 'fake-pass-1',
  url: 'https://qa.example.test',
  notes: '',
  totp: '',
  createdAt: '',
  updatedAt: '',
  ...over,
});
const row = (title: string, duplicate = false): CheckedLogin => ({
  login: { title, username: 'u', password: 'fake-pass-1', url: '', notes: '', totp: '' },
  duplicate,
});

describe('reading a file into the preview', () => {
  it('marks what is already in the vault', async () => {
    const out = await readImportFile(
      file(CSV),
      session,
      () => true,
      () => Promise.resolve([known()]),
    );
    expect(out.kind).toBe('rows');
    expect(out.kind === 'rows' && out.rows.map((r) => r.duplicate)).toEqual([true]);
  });

  it('refuses a file over the cap before reading it', async () => {
    const big = file(CSV, 'x.csv', MAX_IMPORT_BYTES + 1);
    const text = vi.spyOn(big, 'text');
    expect(await readImportFile(big, session, () => true)).toEqual({ kind: 'unreadable' });
    expect(text).not.toHaveBeenCalled();
    const edge = await readImportFile(
      file(CSV, 'x.csv', MAX_IMPORT_BYTES),
      session,
      () => true,
      () => Promise.resolve([]),
    );
    expect(edge.kind).toBe('rows');
  });

  it('calls an unparseable or empty file unreadable', async () => {
    expect(await readImportFile(file('{nope', 'x.json'), session, () => true)).toEqual({
      kind: 'unreadable',
    });
    expect(await readImportFile(file('name,url,username,password\n'), session, () => true)).toEqual(
      { kind: 'unreadable' },
    );
  });

  it('says offline when the vault cannot be listed while still live', async () => {
    const out = await readImportFile(
      file(CSV),
      session,
      () => true,
      () => Promise.reject(new Error('x')),
    );
    expect(out).toEqual({ kind: 'offline' });
  });

  it('drops everything when a lock lands while the file is read', async () => {
    let live = true;
    const slow = {
      name: 'p.csv',
      size: CSV.length,
      text: () => {
        live = false;
        return Promise.resolve(CSV);
      },
    };
    const list = vi.fn();
    expect(await readImportFile(slow, session, () => live, list)).toEqual({ kind: 'stale' });
    expect(list).not.toHaveBeenCalled();
  });

  it('drops the parsed rows when a lock lands while the vault is listed', async () => {
    let live = true;
    const list = () => {
      live = false;
      return Promise.resolve([]);
    };
    expect(await readImportFile(file(CSV), session, () => live, list)).toEqual({ kind: 'stale' });
    live = false;
    const failing = () => Promise.reject(new Error('x'));
    expect(await readImportFile(file(CSV), session, () => live, failing)).toEqual({
      kind: 'stale',
    });
  });
});

describe('confirming the import', () => {
  it('creates only the new ones', async () => {
    const importer = vi.fn().mockResolvedValue({ imported: 1, failed: false });
    const out = await runImport(session, [row('A'), row('B', true)], () => true, importer);
    expect(out).toEqual({ imported: 1, failed: false, fresh: 1 });
    expect(importer.mock.calls[0]?.[1]).toHaveLength(1);
  });

  it('does nothing when the session is already gone', async () => {
    const importer = vi.fn();
    expect(await runImport(session, [row('A')], () => false, importer)).toBeNull();
    expect(importer).not.toHaveBeenCalled();
  });

  it('hands the importer the live check, so a lock mid-way stops it', async () => {
    const importer = vi.fn(async (_s: SecretSession, _l: unknown, isLive?: () => boolean) =>
      isLive?.() ? { imported: 1, failed: false } : { imported: 0, failed: true },
    );
    let live = true;
    const out = await runImport(session, [row('A')], () => live, importer as never);
    expect(out?.failed).toBe(false);
    live = false;
    expect(await runImport(session, [row('A')], () => live, importer as never)).toBeNull();
    expect(importer.mock.calls[0]?.[2]).toBeTypeOf('function');
  });
});
