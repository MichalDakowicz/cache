import { describe, expect, it } from 'vitest';
import { detectAndParse, markDuplicates, siteHost, stripWww } from '../src/secrets/import';

const login = {
  title: 'Mail',
  username: 'qa-user@example.test',
  password: 'fake-pass-1',
  url: 'https://qa.example.test/x',
  notes: '',
  totp: '',
};

describe('www in names', () => {
  it('names an untitled import after its host without a leading www', () => {
    const r = detectAndParse(
      'Passwords.csv',
      'name,url,username,password,note\r\n,https://www.example.test/a,u,p1,\r\n,www2.example.test,u,p2,\r\nWWW Shop,https://www.shop.test,u,p3,\r\n',
    );
    expect(r.logins.map((l) => l.title)).toEqual(['example.test', 'www2.example.test', 'WWW Shop']);
    expect(r.logins[0]?.url).toBe('https://www.example.test/a');
  });
  it('treats a title with or without a leading www as the same duplicate', () => {
    const existing = [{ ...login, title: 'www.example.com' }];
    expect(markDuplicates([{ ...login, title: 'example.com' }], existing)[0]?.duplicate).toBe(true);
  });
});

describe('stripWww', () => {
  it('drops www only when more than one label follows', () => {
    expect(stripWww('www.example.com')).toBe('example.com');
    expect(stripWww('WWW.Example.com')).toBe('Example.com');
    expect(stripWww('www.com')).toBe('www.com');
    expect(stripWww('www2.x.com')).toBe('www2.x.com');
    expect(stripWww('www')).toBe('www');
  });
  it('names a site from a url', () => {
    expect(siteHost('https://WWW.Example.com/a')).toBe('example.com');
    expect(siteHost('www.com')).toBe('www.com');
  });
});
