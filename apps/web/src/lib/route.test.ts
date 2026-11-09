import { describe, expect, it } from 'vitest';
import { parseRoute, routeHash } from './route';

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
