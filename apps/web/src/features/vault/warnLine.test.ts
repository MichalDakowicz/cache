import { describe, expect, it } from 'vitest';
import type { VaultItem } from '@cache/core';
import { reuseSentence, warnFor } from './warnLine';

const login = (id: string, title: string, password: string): VaultItem => ({
  id,
  title,
  username: '',
  password,
  url: '',
  notes: '',
  totp: '',
  createdAt: '',
  updatedAt: '',
});
const STRONG = 'k7#Qz9-vRx2!mLp4wT8&';

describe('the reuse sentence', () => {
  it('names one, two, or two and a count', () => {
    expect(reuseSentence(['Steam'])).toBe('This password is also used for Steam.');
    expect(reuseSentence(['Steam', 'Proton'])).toBe(
      'This password is also used for Steam and Proton.',
    );
    expect(reuseSentence(['Steam', 'Proton', 'Epic'])).toBe(
      'This password is also used for Steam, Proton and 1 more.',
    );
    expect(reuseSentence(['Steam', 'Proton', 'Epic', 'Gog'])).toBe(
      'This password is also used for Steam, Proton and 2 more.',
    );
  });
  it('does not name the same title twice', () => {
    expect(reuseSentence(['Steam', 'Steam'])).toBe('This password is also used for Steam.');
  });
});

describe('the warn line', () => {
  it('says where a password is reused', () => {
    const items = [login('a', 'GitHub', STRONG), login('b', 'Steam', STRONG)];
    expect(warnFor('a', items)).toBe('This password is also used for Steam.');
    expect(warnFor('b', items)).toBe('This password is also used for GitHub.');
  });
  it('says weak when it is weak and not reused', () => {
    const items = [login('a', 'GitHub', 'abc123'), login('b', 'Steam', STRONG)];
    expect(warnFor('a', items)).toBe('This password is weak.');
    expect(warnFor('b', items)).toBeNull();
  });
  it('lets reuse win over weak, so there is one line only', () => {
    const items = [login('a', 'GitHub', 'abc123'), login('b', 'Steam', 'abc123')];
    expect(warnFor('a', items)).toBe('This password is also used for Steam.');
  });
  it('does not count empty passwords as reused or weak, next to a real one', () => {
    const items = [login('a', 'GitHub', ''), login('b', 'Steam', ''), login('c', 'Epic', STRONG)];
    expect(items.map((i) => warnFor(i.id, items))).toEqual([null, null, null]);
  });
  it('says nothing for an empty password or an unknown login', () => {
    const items = [login('a', 'GitHub', ''), login('b', 'Steam', '')];
    expect(warnFor('a', items)).toBeNull();
    expect(warnFor('zzz', items)).toBeNull();
  });
});
