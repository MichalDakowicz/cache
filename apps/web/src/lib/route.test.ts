import { describe, expect, it } from 'vitest';
import {
  envsHash,
  envsTarget,
  openHash,
  openTarget,
  parseRoute,
  routeHash,
  vaultHash,
  vaultTarget,
} from './route';

describe('route', () => {
  it('reads the section from the hash', () => {
    expect(parseRoute('#/vault')).toEqual({ section: 'vault', rest: [] });
    expect(parseRoute('#/notes/abc?x=1')).toEqual({ section: 'notes', rest: ['abc'] });
  });
  it('falls back to notes for anything unknown or empty', () => {
    expect(parseRoute('')).toEqual({ section: 'notes', rest: [] });
    expect(parseRoute('#/nope/deeper')).toEqual({ section: 'notes', rest: [] });
  });
  it('round-trips', () => {
    expect(parseRoute(routeHash('envs', ['x']))).toEqual({ section: 'envs', rest: ['x'] });
  });
});

describe('open targets', () => {
  it('writes and reads a note or doc in the notes section', () => {
    expect(openHash('note', 'abc')).toBe('#/notes/n/abc');
    expect(openTarget(parseRoute('#/notes/n/abc'))).toEqual({ kind: 'note', id: 'abc' });
    expect(openTarget(parseRoute(openHash('doc', 'a b/c')))).toEqual({ kind: 'doc', id: 'a b/c' });
  });
  it('ignores anything else', () => {
    expect(openTarget(parseRoute('#/notes'))).toBeNull();
    expect(openTarget(parseRoute('#/notes/x/abc'))).toBeNull();
    expect(openTarget(parseRoute('#/notes/n'))).toBeNull();
    expect(openTarget(parseRoute('#/notes/n/a/b'))).toBeNull();
    expect(openTarget(parseRoute('#/settings/n/abc'))).toBeNull();
    expect(openTarget(parseRoute('#/notes/n/%E0%A4%A'))).toBeNull();
  });
});

describe('vault selection', () => {
  it('writes and reads the selected login', () => {
    expect(vaultHash()).toBe('#/vault');
    expect(vaultHash('a b')).toBe('#/vault/a%20b');
    expect(vaultTarget(parseRoute('#/vault/a%20b'))).toBe('a b');
  });
  it('keeps a badly escaped id as written, so it matches no login', () => {
    expect(vaultTarget(parseRoute('#/vault/%E0%A4%A'))).toBe('%E0%A4%A');
  });
  it('has no id without one, on other sections, or with extra segments', () => {
    expect(vaultTarget(parseRoute('#/vault'))).toBeNull();
    expect(vaultTarget(parseRoute('#/envs/x'))).toBeNull();
    expect(vaultTarget(parseRoute('#/vault/x/y'))).toBeNull();
  });
});

describe('env file selection', () => {
  it('writes and reads the open file', () => {
    expect(envsHash()).toBe('#/envs');
    expect(envsHash('a b')).toBe('#/envs/a%20b');
    expect(envsTarget(parseRoute('#/envs/a%20b'))).toBe('a b');
  });
  it('keeps a badly escaped id as written', () => {
    expect(envsTarget(parseRoute('#/envs/%E0%A4%A'))).toBe('%E0%A4%A');
  });
  it('has no id without one, on other sections, or with extra segments', () => {
    expect(envsTarget(parseRoute('#/envs'))).toBeNull();
    expect(envsTarget(parseRoute('#/vault/x'))).toBeNull();
    expect(envsTarget(parseRoute('#/envs/x/y'))).toBeNull();
  });
});
