import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SecretSession } from '@cache/core';

const live = vi.hoisted(() => ({ session: null as unknown }));
vi.mock('../lock/secretsSession', () => ({ secretsSession: () => live.session }));

const { clearImport, pendingImport } = await import('../envs/envUndoStore');
const { holdEnvFile, isEnvFile } = await import('./envImport');

const session = {} as SecretSession;
beforeEach(() => {
  live.session = session;
});
afterEach(clearImport);

const file = (name: string, text: string, size = text.length) => ({
  name,
  size,
  text: () => Promise.resolve(text),
});

describe('env import', () => {
  it('knows a dotenv file by its name', () => {
    for (const name of ['.env', '.env.production', 'matro.env', 'dir/.env.local', '.ENV']) {
      expect(isEnvFile(name)).toBe(true);
    }
    for (const name of ['passwords.csv', 'export.json', 'environment.txt', 'env']) {
      expect(isEnvFile(name)).toBe(false);
    }
  });
  it('holds the text with the file base name as the project name and its own file name', async () => {
    expect(await holdEnvFile(file('matro.env', 'KEY=fake-value-1\n'))).toBe('held');
    expect(pendingImport()).toEqual({
      name: 'matro',
      fileName: 'matro.env',
      text: 'KEY=fake-value-1\n',
    });
  });
  it('keeps the original name of a .env.production and proposes no project name', async () => {
    expect(await holdEnvFile(file('dir/.env.production', 'KEY=fake-value-1\n'))).toBe('held');
    expect(pendingImport()).toMatchObject({ name: '', fileName: '.env.production' });
  });
  it('refuses a file with no keys, too big or binary, and keeps nothing', async () => {
    expect(await holdEnvFile(file('.env', '# nothing\n'))).toBe('unreadable');
    expect(await holdEnvFile(file('.env', 'A=fake-value-1', 2 * 1024 * 1024))).toBe('unreadable');
    expect(await holdEnvFile(file('.env', 'A=fake\0value'))).toBe('unreadable');
    expect(pendingImport()).toBeNull();
  });
  it('holds nothing when secrets are locked, before or while the file is read', async () => {
    live.session = null;
    expect(await holdEnvFile(file('.env', 'A=fake-value-1\n'))).toBe('locked');
    expect(pendingImport()).toBeNull();
    live.session = session;
    const slow = {
      name: '.env',
      size: 20,
      text: async () => {
        live.session = null;
        return 'A=fake-value-1\n';
      },
    };
    expect(await holdEnvFile(slow)).toBe('locked');
    expect(pendingImport()).toBeNull();
  });
});
