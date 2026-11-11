import { afterEach, describe, expect, it } from 'vitest';
import { clearImport, pendingImport } from '../envs/envUndoStore';
import { holdEnvFile, isEnvFile } from './envImport';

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
  it('holds the text with the file base name as the project name', async () => {
    expect(await holdEnvFile(file('matro.env', 'KEY=fake-value-1\n'))).toBe('held');
    expect(pendingImport()).toEqual({ name: 'matro', text: 'KEY=fake-value-1\n' });
  });
  it('refuses a file with no keys or too big, and keeps nothing', async () => {
    expect(await holdEnvFile(file('.env', '# nothing\n'))).toBe('unreadable');
    expect(await holdEnvFile(file('.env', 'A=fake-value-1', 2 * 1024 * 1024))).toBe('unreadable');
    expect(pendingImport()).toBeNull();
  });
});
