import { describe, expect, it, vi } from 'vitest';
import { FakeDb } from './secretsFake';

const db = new FakeDb();
vi.mock('../src/auth', () => ({ getClient: () => db }));

const S = await import('../src/secrets');
const KDF = { m: 8, t: 1, p: 1 };

const bw = (items: unknown[], extra = {}) =>
  JSON.stringify({ encrypted: false, folders: [], items, ...extra });
const unreadable = expect.objectContaining({ code: 'unreadable-import' });

describe('parseCsv', () => {
  it('handles quotes, escapes, CRLF, embedded newlines and a BOM', () => {
    const rows = S.parseCsv('﻿a,b\r\n"x,1","he said ""hi"""\r\n"l1\nl2",\r\n');
    expect(rows).toEqual([
      ['a', 'b'],
      ['x,1', 'he said "hi"'],
      ['l1\nl2', ''],
    ]);
  });
  it('keeps a last row without a trailing newline and skips blank lines', () => {
    expect(S.parseCsv('a,b\n\n1,2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });
});

describe('bitwarden', () => {
  it('reads logins only', () => {
    const text = bw([
      {
        type: 1,
        name: 'Mail',
        notes: 'n',
        login: {
          username: 'qa-user@example.test',
          password: 'fake-pass-1',
          totp: 'FAKEBASE32',
          uris: [{ uri: 'https://qa.example.test/in' }],
        },
      },
      { type: 2, name: 'Secret note' },
      { type: 3, name: 'Card' },
      { type: 1, name: '', login: { username: 'bare', password: null, uris: [] } },
    ]);
    const r = S.detectAndParse('export.json', text);
    expect(r.format).toBe('bitwarden');
    expect(r.logins).toEqual([
      {
        title: 'Mail',
        username: 'qa-user@example.test',
        password: 'fake-pass-1',
        url: 'https://qa.example.test/in',
        notes: 'n',
        totp: 'FAKEBASE32',
      },
      { title: 'bare', username: 'bare', password: '', url: '', notes: '', totp: '' },
    ]);
  });
  it('rejects encrypted, malformed and wrong-shaped files', () => {
    for (const t of [bw([], { encrypted: true }), '{nope', '{"a":1}', '{"items":3}']) {
      expect(() => S.detectAndParse('x.json', t)).toThrowError(unreadable);
    }
  });
});

describe('csv formats', () => {
  it('reads a Chrome export and falls back to the host for the title', () => {
    const r = S.detectAndParse(
      'Passwords.csv',
      'name,url,username,password,note\r\n,https://qa.example.test/a,qa-user@example.test,fake-pass-1,"two\nlines"\r\nSite,,u,fake-pass-2,\r\n',
    );
    expect(r.format).toBe('chrome');
    expect(r.logins[0]).toMatchObject({
      title: 'qa.example.test',
      notes: 'two\nlines',
      password: 'fake-pass-1',
    });
    expect(r.logins[1]).toMatchObject({ title: 'Site', url: '' });
  });
  it('reads KeePass 2 headers', () => {
    const r = S.detectAndParse(
      'k.csv',
      '"Account","Login Name","Password","Web Site","Comments"\n"Mail","qa-user@example.test","fake-pass-1","https://qa.example.test","c"',
    );
    expect(r.format).toBe('keepass');
    expect(r.logins[0]).toEqual({
      title: 'Mail',
      username: 'qa-user@example.test',
      password: 'fake-pass-1',
      url: 'https://qa.example.test',
      notes: 'c',
      totp: '',
    });
  });
  it('reads KeePassXC headers case-insensitively, with TOTP', () => {
    const r = S.detectAndParse(
      'x.csv',
      'Group,TITLE,username,PASSWORD,Url,Notes,Totp\nG,Mail,qa-user@example.test,fake-pass-1,qa.example.test,,FAKEBASE32',
    );
    expect(r.format).toBe('keepass');
    expect(r.logins[0]).toMatchObject({
      title: 'Mail',
      totp: 'FAKEBASE32',
      url: 'qa.example.test',
    });
  });
  it('drops fully empty rows and rejects unknown content', () => {
    expect(S.detectAndParse('c.csv', 'name,url,username,password\n,,,\n').logins).toEqual([]);
    expect(() => S.detectAndParse('c.csv', 'a,b\n1,2')).toThrowError(unreadable);
    expect(() => S.detectAndParse('c.md', '# hi')).toThrowError(unreadable);
    expect(() => S.detectAndParse('c.csv', '')).toThrowError(unreadable);
  });
});

describe('markDuplicates', () => {
  const login = {
    title: 'Mail',
    username: 'qa-user@example.test',
    password: 'fake-pass-1',
    url: 'https://QA.example.test/x',
    notes: '',
    totp: '',
  };
  it('matches on title, username, password and host, ignoring host case and path', () => {
    const existing = [{ ...login, url: 'https://qa.example.test/other' }];
    const other = { ...login, password: 'fake-pass-2' };
    expect(S.markDuplicates([login, other], existing).map((c) => c.duplicate)).toEqual([
      true,
      false,
    ]);
  });
  it('marks a repeat inside the file', () => {
    expect(S.markDuplicates([login, login], []).map((c) => c.duplicate)).toEqual([false, true]);
  });
});

describe('importLogins', () => {
  it('creates in order and reports how many made it when one fails', async () => {
    const s = await S.setupSecrets('pw', { kdf: KDF });
    const mk = (n: number) => ({
      title: `t${n}`,
      username: 'qa-user@example.test',
      password: `fake-pass-${n}`,
      url: '',
      notes: '',
      totp: '',
    });
    expect(await S.importLogins(s, [mk(1), mk(2)])).toEqual({ imported: 2, failed: false });
    expect((await S.listVaultItems(s)).map((i) => i.title)).toEqual(['t1', 't2']);
    s.lock();
    expect(await S.importLogins(s, [mk(3)])).toEqual({ imported: 0, failed: true });
  });
});

describe('csv reader edge cases', () => {
  it('throws when the file ends inside a quote', () => {
    expect(() => S.parseCsv('a,b\n"open,1\n2,3')).toThrowError(unreadable);
    expect(() =>
      S.detectAndParse('c.csv', 'name,url,username,password\n"x,,u,fake-pass-1'),
    ).toThrowError(unreadable);
  });
  it('starts a quoted field after leading spaces', () => {
    expect(S.parseCsv('a,b\n  "x,1", "y"')).toEqual([
      ['a', 'b'],
      ['x,1', 'y'],
    ]);
  });
  it('picks the delimiter from the header line', () => {
    expect(S.detectDelimiter('a;b;c\n1,2;3')).toBe(';');
    expect(S.detectDelimiter('a\tb\tc')).toBe('\t');
    expect(S.detectDelimiter('a,b;c')).toBe(',');
    expect(S.detectDelimiter('"a;b;c",d')).toBe(',');
    expect(S.detectDelimiter('')).toBe(',');
  });
  it('reads a semicolon- and a tab-separated export', () => {
    const semi = S.detectAndParse(
      'p.csv',
      'name;url;username;password\nSite;https://qa.example.test;u;fake-pass-1',
    );
    expect(semi.logins[0]).toMatchObject({ title: 'Site', username: 'u', password: 'fake-pass-1' });
    const tab = S.detectAndParse('p.csv', 'name\turl\tusername\tpassword\nSite\t\tu\tfake-pass-1');
    expect(tab.logins[0]).toMatchObject({ title: 'Site', password: 'fake-pass-1' });
  });
});

describe('more csv formats', () => {
  it('reads a Bitwarden CSV export, logins only, first address only', () => {
    const header =
      'folder,favorite,type,name,notes,fields,reprompt,login_uri,login_username,login_password,login_totp';
    const r = S.detectAndParse(
      'bitwarden_export.csv',
      `${header}\n` +
        `,0,login,Mail,n,,0,"https://qa.example.test/a\nhttps://other.example.test",qa-user@example.test,fake-pass-1,JBSWY3DPEHPK3PXP\n` +
        `,0,note,Secret note,hidden,,0,,,,\n` +
        `,0,card,Card,,,0,,,,\n`,
    );
    expect(r.format).toBe('bitwarden');
    expect(r.logins).toEqual([
      {
        title: 'Mail',
        username: 'qa-user@example.test',
        password: 'fake-pass-1',
        url: 'https://qa.example.test/a',
        notes: 'n',
        totp: 'JBSWY3DPEHPK3PXP',
      },
    ]);
  });
  it('reads a Firefox export and takes the title from the host', () => {
    const r = S.detectAndParse(
      'logins.csv',
      '"url","username","password","httpRealm","formActionOrigin","guid","timeCreated","timeLastUsed","timePasswordChanged"\n' +
        '"https://qa.example.test/login","qa-user@example.test","fake-pass-1","","https://qa.example.test","{guid}","1","2","3"',
    );
    expect(r.format).toBe('firefox');
    expect(r.logins[0]).toMatchObject({
      title: 'qa.example.test',
      username: 'qa-user@example.test',
      password: 'fake-pass-1',
      url: 'https://qa.example.test/login',
    });
  });
  it('reads an OTPAuth column as the one-time key', () => {
    const link = 'otpauth://totp/Example:me?secret=JBSWY3DPEHPK3PXP&issuer=Example';
    const r = S.detectAndParse(
      's.csv',
      `Title,URL,Username,Password,Notes,OTPAuth\nMail,qa.example.test,u,fake-pass-1,,${link}`,
    );
    expect(r.logins[0]?.totp).toBe(link);
  });
  it('picks a column by the order of the options, not of the header', () => {
    const r = S.detectAndParse(
      'x.csv',
      'Name,Title,Username,Password,Url,Notes\nignored,Wanted,u,fake-pass-1,qa.example.test,',
    );
    expect(r.logins[0]?.title).toBe('Wanted');
  });
});

describe('one-time keys at import', () => {
  it('drops a key that cannot make a code and keeps the login', () => {
    const text = bw([
      { type: 1, name: 'A', login: { password: 'fake-pass-1', totp: '!!not a key!!' } },
      {
        type: 1,
        name: 'B',
        login: { password: 'fake-pass-2', totp: 'otpauth://hotp/x?secret=JBSWY3DPEHPK3PXP' },
      },
      { type: 1, name: 'C', login: { password: 'fake-pass-3', totp: ' JBSWY3DPEHPK3PXP ' } },
    ]);
    expect(S.detectAndParse('x.json', text).logins.map((l) => [l.title, l.totp])).toEqual([
      ['A', ''],
      ['B', ''],
      ['C', 'JBSWY3DPEHPK3PXP'],
    ]);
  });
});

describe('detectAndParse', () => {
  it('refuses a name that is neither .json nor .csv', () => {
    expect(() => S.detectAndParse('export.txt', 'name,url,username,password\n,,,')).toThrowError(
      unreadable,
    );
    expect(() => S.detectAndParse('export', '')).toThrowError(unreadable);
  });
  it('refuses a .json that holds CSV, and braces that are not a Bitwarden export', () => {
    expect(() => S.detectAndParse('x.json', 'name,url,username,password\n,,,')).toThrowError(
      unreadable,
    );
    expect(() => S.detectAndParse('notes.txt', '{ not json at all')).toThrowError(unreadable);
    expect(() => S.detectAndParse('x.csv', '{"items":[]}')).not.toThrow();
    expect(() => S.detectAndParse('x.csv', '{"folders":[]}')).toThrowError(unreadable);
  });
});

describe('importLogins guard', () => {
  it('stops creating when the session is no longer live', async () => {
    const s = await S.unlockSecrets('pw');
    const mk = (n: number) => ({
      title: `g${n}`,
      username: '',
      password: `fake-pass-${n}`,
      url: '',
      notes: '',
      totp: '',
    });
    let live = true;
    const isLive = () => live;
    const first = S.importLogins(s, [mk(1), mk(2), mk(3)], () => {
      const now = isLive();
      live = false;
      return now;
    });
    expect(await first).toEqual({ imported: 1, failed: true });
    expect((await S.listVaultItems(s)).filter((i) => i.title.startsWith('g'))).toHaveLength(1);
  });
});
