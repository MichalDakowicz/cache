import { describe, expect, it } from 'vitest';
import { openHash, openTarget, parseRoute, routeHash } from './route';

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
