import { describe, expect, it } from 'vitest';
import {
  changedWhen,
  copyToast,
  differLabel,
  fileNameFor,
  filterGroups,
  keyCount,
  keysLabel,
  MASK,
  metaText,
  parseKeyValue,
  projectNameFor,
  shownValue,
  validKey,
  type ProjectGroup,
} from './envText';

const entry = (key: string, value = 'fake-value-1', masked?: boolean) => ({
  key,
  value,
  ...(masked !== undefined && { masked }),
});

describe('key validation', () => {
  it('takes letters, digits and underscores, not starting with a digit', () => {
    for (const k of ['A', 'API_KEY', '_x', 'a1', 'Db_2']) expect(validKey(k)).toBe(true);
    for (const k of ['', '1A', 'A-B', 'A B', 'A.B', 'é']) expect(validKey(k)).toBe(false);
  });
  it('reads KEY=value as typed', () => {
    expect(parseKeyValue('PORT=8080')).toEqual({ key: 'PORT', value: '8080' });
    expect(parseKeyValue(' PORT = a=b ')).toEqual({ key: 'PORT', value: 'a=b' });
    expect(parseKeyValue('EMPTY=')).toEqual({ key: 'EMPTY', value: '' });
  });
  it('refuses no key, no equals sign or a bad key', () => {
    for (const t of ['', 'PORT', '=x', '1A=x', 'A B=x']) expect(parseKeyValue(t)).toBeNull();
  });
});

describe('labels', () => {
  const now = Date.parse('2026-11-11T12:00:00Z');
  const ago = (ms: number) => new Date(now - ms).toISOString();
  const H = 3_600_000;
  it('counts keys, not comments', () => {
    expect(
      keyCount([
        { type: 'comment', text: '# x' },
        { type: 'blank' },
        { type: 'entry', key: 'A', value: '1', quote: '', exported: false },
      ]),
    ).toBe(1);
    expect(keysLabel(1)).toBe('1 key');
    expect(keysLabel(8)).toBe('8 keys');
    expect(keysLabel(0)).toBe('0 keys');
  });
  it('says yesterday for a day ago', () => {
    expect(changedWhen(ago(30 * H), now)).toBe('changed yesterday');
    expect(changedWhen(ago(5 * H), now)).toBe('changed 5 hours ago');
    expect(changedWhen(ago(72 * H), now)).toBe('changed 3 days ago');
    expect(metaText(8, ago(30 * H), now)).toBe('8 keys · changed yesterday');
  });
  it('words the differ count', () => {
    expect(differLabel(2)).toBe('2 differ from .env');
    expect(differLabel(1)).toBe('1 differs from .env');
  });
});

describe('value display', () => {
  it('hides what the rule or the override hides, until shown', () => {
    expect(shownValue(entry('API_KEY'), false)).toEqual({ text: MASK, masked: true });
    expect(shownValue(entry('API_KEY'), true)).toEqual({ text: 'fake-value-1', masked: false });
    expect(shownValue(entry('PORT', '8080'), false)).toEqual({ text: '8080', masked: false });
    expect(shownValue(entry('PORT', '8080', true), false).masked).toBe(true);
    expect(shownValue(entry('API_KEY', 'x', false), false).masked).toBe(false);
  });
  it('shows nothing for an empty hidden value', () => {
    expect(shownValue(entry('API_KEY', ''), false)).toEqual({ text: '', masked: true });
  });
});

describe('copy toasts', () => {
  it('names the key for a plain value, and a hidden one clears', () => {
    expect(copyToast(entry('PORT', '8080'), 'button', 'clears in 30 s')).toEqual({
      text: 'PORT copied',
      secret: false,
    });
    expect(copyToast(entry('PORT', '8080'), 'menu', 'clears in 30 s')).toEqual({
      text: 'PORT copied',
      secret: false,
    });
    expect(copyToast(entry('API_KEY'), 'menu', 'clears in 30 s')).toEqual({
      text: 'Value copied · clears in 30 s',
      secret: true,
    });
    expect(copyToast(entry('API_KEY'), 'button', 'clears in 1 min')).toEqual({
      text: 'API_KEY copied · clears in 1 min',
      secret: true,
    });
  });
});

describe('list search', () => {
  const groups: ProjectGroup[] = [
    {
      id: 'p1',
      name: 'matro',
      files: [
        { id: 'a', name: '.env', keys: 2, keyNames: ['PORT', 'API_KEY'] },
        { id: 'b', name: '.env.production', keys: 1, keyNames: ['NODE_ENV'] },
      ],
    },
    { id: 'p2', name: 'cache', files: [{ id: 'c', name: '.env', keys: 1, keyNames: ['URL'] }] },
  ];
  it('keeps everything for an empty query', () => {
    expect(filterGroups(groups, '  ')).toBe(groups);
  });
  it('matches a project by name and keeps all its files', () => {
    expect(filterGroups(groups, 'MATRO').map((g) => g.files.length)).toEqual([2]);
  });
  it('matches file names and key names, dropping empty projects', () => {
    expect(filterGroups(groups, 'production')[0]?.files.map((f) => f.id)).toEqual(['b']);
    expect(filterGroups(groups, 'api_key').map((g) => g.id)).toEqual(['p1']);
    expect(filterGroups(groups, 'zzz')).toEqual([]);
  });
});

describe('names from files', () => {
  it('takes the base name of a dropped file', () => {
    expect(fileNameFor('dir/.env.local')).toBe('.env.local');
    expect(fileNameFor(String.raw`C:\work\.env`)).toBe('.env');
  });
  it('makes a project name from it', () => {
    expect(projectNameFor('matro.env')).toBe('matro');
    expect(projectNameFor('.env.production')).toBe('');
    expect(projectNameFor('dir/matro.env')).toBe('matro');
    expect(projectNameFor('.env')).toBe('');
  });
});
