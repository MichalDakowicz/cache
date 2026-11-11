import { describe, expect, it } from 'vitest';
import { envEntries, matchRange, paletteEntries, vaultEntries, withResults } from './palette';

describe('palette', () => {
  it('lists navigation and actions for an empty query, no ask row', () => {
    const ids = paletteEntries('').map((e) => e.id);
    expect(ids).toContain('go:vault');
    expect(ids).toContain('new-note');
    expect(ids).not.toContain('ask');
  });
  it('filters by label and always offers to ask once something is typed', () => {
    const ids = paletteEntries('no').map((e) => e.id);
    expect(ids).toEqual(['go:notes', 'new-note', 'lock', 'ask']);
    expect(paletteEntries('zzz').map((e) => e.id)).toEqual(['ask']);
  });
  it('finds the range to highlight', () => {
    expect(matchRange('New note', 'NOTE')).toEqual([4, 8]);
    expect(matchRange('New note', '')).toBeNull();
  });
});

describe('vault entries', () => {
  const logins = [
    { id: 'a', title: 'GitHub', username: 'you@example.com' },
    { id: 'b', title: 'Router', username: 'admin' },
    { id: 'c', title: 'NAS', username: '' },
  ];
  it('lists nothing until something is typed', () => {
    expect(vaultEntries(logins, '')).toEqual([]);
    expect(vaultEntries([], 'git')).toEqual([]);
  });
  it('matches the title or the username and shows the username quietly', () => {
    expect(vaultEntries(logins, 'git')).toEqual([
      { id: 'vault:a', group: 'Vault', icon: 'key', label: 'GitHub', hint: 'you@example.com' },
    ]);
    expect(vaultEntries(logins, 'admin').map((e) => e.label)).toEqual(['Router']);
    expect(vaultEntries(logins, 'nas')[0]).not.toHaveProperty('hint');
  });
  it('caps the list', () => {
    const many = Array.from({ length: 9 }, (_, i) => ({
      id: String(i),
      title: 'Mail',
      username: '',
    }));
    expect(vaultEntries(many, 'mail')).toHaveLength(5);
  });
  it('sits between search results and navigation', () => {
    const merged = withResults(paletteEntries('vault'), [], vaultEntries(logins, 'git'));
    expect(merged[0]?.group).toBe('Vault');
    expect(merged.map((e) => e.id)).toContain('go:vault');
  });
});

describe('env entries', () => {
  const files = [
    { id: 'a', project: 'matro', file: '.env' },
    { id: 'b', project: 'matro', file: '.env.production' },
    { id: 'c', project: 'cache', file: '.env.example' },
  ];
  it('lists nothing until something is typed', () => {
    expect(envEntries(files, '')).toEqual([]);
  });
  it('labels files as project / file and matches either part', () => {
    expect(envEntries(files, 'matro').map((e) => e.label)).toEqual([
      'matro / .env',
      'matro / .env.production',
    ]);
    expect(envEntries(files, 'example')[0]).toMatchObject({
      id: 'env:c',
      group: 'Envs',
      icon: 'env',
      label: 'cache / .env.example',
    });
    expect(envEntries(files, 'zzz')).toEqual([]);
  });
  it('caps the list and sits after vault logins, before navigation', () => {
    const many = Array.from({ length: 9 }, (_, i) => ({
      id: String(i),
      project: 'p',
      file: '.env',
    }));
    expect(envEntries(many, 'p')).toHaveLength(5);
    const local = paletteEntries('');
    const env = envEntries(files, 'matro');
    const vault = vaultEntries([{ id: 'v', title: 'matro', username: '' }], 'matro');
    const ids = withResults(local, [], vault, env).map((e) => e.group);
    expect(ids.slice(0, 3)).toEqual(['Vault', 'Envs', 'Envs']);
  });
});
