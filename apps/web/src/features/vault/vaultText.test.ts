import { describe, expect, it } from 'vitest';
import {
  badgeLetter,
  changedLabel,
  filterLogins,
  openableUrl,
  changedFields,
  mainLabel,
  subLine,
  storedTotp,
  tidy,
  titleFor,
  siteHost,
  urlHost,
  type LoginFields,
} from './vaultText';

const f = (o: Partial<LoginFields> = {}): LoginFields => ({
  title: '',
  username: '',
  password: '',
  url: '',
  notes: '',
  totp: '',
  ...o,
});

describe('urls', () => {
  it('reads the host with or without a scheme, path or port', () => {
    expect(urlHost('https://github.com/login')).toBe('github.com');
    expect(urlHost('192.168.1.40:8080/x')).toBe('192.168.1.40');
    expect(urlHost('  ')).toBe('');
  });
  it('names a site without a leading www, only when a dot follows', () => {
    expect(siteHost('www.com')).toBe('www.com');
    expect(siteHost('www. x')).toBe('www. x');
    expect(siteHost('  www. x ')).toBe('www. x');
    expect(siteHost('https://www.github.com/login')).toBe('github.com');
    expect(siteHost('WWW.Example.com')).toBe('example.com');
    expect(siteHost('www')).toBe('www');
    expect(siteHost('www2.x.com')).toBe('www2.x.com');
    expect(titleFor(f({ url: 'www.github.com' }))).toBe('github.com');
    expect(subLine({ title: 'Mail', username: 'me', url: 'www.example.com' })).toBe(
      'me · example.com',
    );
  });
  it('opens web addresses only, adding https when there is no scheme', () => {
    expect(openableUrl('github.com')).toBe('https://github.com/');
    expect(openableUrl('http://router.lan')).toBe('http://router.lan/');
    expect(openableUrl('javascript://x')).toBeNull();
    expect(openableUrl('')).toBeNull();
  });
});

describe('rows', () => {
  it('builds the sub-line from whichever of username and host exist', () => {
    const sub = (title: string, username: string, url: string) => subLine({ title, username, url });
    expect(sub('Router', 'admin', '192.168.1.1')).toBe('admin · 192.168.1.1');
    expect(sub('Supabase Studio', '', 'https://cache.home.arpa')).toBe('cache.home.arpa');
    expect(sub('Steam', 'player_one', '')).toBe('player_one');
    expect(sub('X', '', '')).toBe('');
  });
  it('drops a host that repeats the title, but only next to a username', () => {
    const sub = (title: string, username: string, url: string) => subLine({ title, username, url });
    expect(sub('GitHub', 'you@example.com', 'github.com')).toBe('you@example.com');
    expect(sub('github.com', 'me', 'https://github.com/x')).toBe('me');
    expect(sub('My GitHub.com login', 'me', 'github.com')).toBe('me');
    expect(sub('GitHub', 'me', 'www.github.com')).toBe('me');
    expect(sub('QA GitHub', 'qa-user', 'github.com')).toBe('qa-user');
    expect(sub('Work github login', 'me', 'github.com')).toBe('me');
    expect(sub('GitHubber', 'me', 'github.com')).toBe('me · github.com');
    expect(sub('Git', 'me', 'github.com')).toBe('me · github.com');
    expect(sub('GitHub', '', 'github.com')).toBe('github.com');
    expect(sub('192', 'admin', '192.168.1.1')).toBe('admin · 192.168.1.1');
  });
  it('compares the registrable label, not the first one', () => {
    const sub = (title: string, username: string, url: string) => subLine({ title, username, url });
    expect(sub('QA Mail', 'mail-user', 'mail.example.test')).toBe('mail-user · mail.example.test');
    expect(sub('QA GitHub', 'qa-user', 'github.com')).toBe('qa-user');
    expect(sub('Example', 'me', 'www.example.co.uk')).toBe('me');
    expect(sub('Mail', 'me', 'www.example.co.uk')).toBe('me · example.co.uk');
    expect(sub('Docs', 'me', 'docs.github.com')).toBe('me · docs.github.com');
    expect(sub('Router', 'me', 'localhost')).toBe('me · localhost');
    expect(sub('localhost', 'me', 'localhost')).toBe('me');
  });
  it('finds the main label before the public suffix', () => {
    expect(mainLabel('mail.example.test')).toBe('example');
    expect(mainLabel('www.example.co.uk')).toBe('example');
    expect(mainLabel('example.com.au')).toBe('example');
    expect(mainLabel('github.com')).toBe('github');
    expect(mainLabel('localhost')).toBe('localhost');
  });
  it('takes the first letter of the title', () => {
    expect(badgeLetter(' github')).toBe('G');
    expect(badgeLetter('')).toBe('');
  });
  it('filters by title, username and host, never the password', () => {
    const all = [
      f({ title: 'GitHub', username: 'you@example.com', url: 'github.com', password: 'hunter2' }),
      f({ title: 'Router', username: 'admin', url: 'http://192.168.1.1' }),
    ];
    expect(filterLogins(all, '')).toBe(all);
    expect(filterLogins(all, 'GIT').map((l) => l.title)).toEqual(['GitHub']);
    expect(filterLogins(all, 'admin').map((l) => l.title)).toEqual(['Router']);
    expect(filterLogins(all, '192.168').map((l) => l.title)).toEqual(['Router']);
    expect(filterLogins(all, 'hunter2')).toEqual([]);
  });
});

describe('saving', () => {
  it('falls back from title to website host to username, else nothing', () => {
    expect(titleFor(f({ title: ' Mail ', url: 'x.com' }))).toBe('Mail');
    expect(titleFor(f({ url: 'https://x.com/a', username: 'me' }))).toBe('x.com');
    expect(titleFor(f({ username: ' me ' }))).toBe('me');
    expect(titleFor(f())).toBe('');
  });
  it('trims everything but the password and notes', () => {
    const typed = f({ title: ' a ', username: ' b ', url: ' c ', password: ' p ', notes: ' n ' });
    expect(tidy(typed)).toEqual({
      title: 'a',
      username: 'b',
      url: 'c',
      password: ' p ',
      notes: ' n ',
      totp: '',
    });
  });
  it('stores a setup key without spaces and a link as typed, trimmed', () => {
    expect(storedTotp(' jbsw y3dp ehpk 3pxp ')).toBe('JBSWY3DPEHPK3PXP'.toLowerCase());
    expect(storedTotp(' otpauth://totp/x?secret=ABC D ')).toBe('otpauth://totp/x?secret=ABC D');
    expect(storedTotp('  ')).toBe('');
    expect(tidy(f({ title: 'a', totp: 'abc def' })).totp).toBe('abcdef');
  });
  it('reports only the fields that differ from the starting snapshot', () => {
    const before = f({ title: 'a', password: 'p', username: 'u' });
    expect(changedFields(before, tidy(before))).toEqual({});
    expect(changedFields(before, tidy({ ...before, notes: 'x' }))).toEqual({ notes: 'x' });
    expect(changedFields(before, tidy({ ...before, password: 'q', url: 'z.io' }))).toEqual({
      password: 'q',
      url: 'z.io',
    });
  });
  it('does not call a trimmed stored value a change', () => {
    const before = f({ title: 'a', username: ' u ' });
    expect(changedFields(before, tidy(before))).toEqual({});
  });
});

describe('changedLabel', () => {
  const now = Date.parse('2026-11-10T12:00:00Z');
  const at = (ms: number) => new Date(now - ms).toISOString();
  it('reads like the prototype header', () => {
    expect(changedLabel(at(10_000), now)).toBe('Changed just now');
    expect(changedLabel(at(60_000), now)).toBe('Changed 1 minute ago');
    expect(changedLabel(at(3 * 3_600_000), now)).toBe('Changed 3 hours ago');
    expect(changedLabel(at(2 * 86_400_000), now)).toBe('Changed 2 days ago');
    expect(changedLabel(at(95 * 86_400_000), now)).toBe('Changed 3 months ago');
    expect(changedLabel(at(800 * 86_400_000), now)).toBe('Changed 2 years ago');
  });
});
