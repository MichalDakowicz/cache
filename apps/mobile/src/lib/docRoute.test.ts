import { describe, expect, it } from 'vitest';
import { routeOf } from './docRoute';

describe('routeOf', () => {
  it('keeps the new route key once the doc has an id', () => {
    const fresh = routeOf({ kind: 'new', key: 3, initialBody: '# ', from: null }, null);
    expect(fresh).toMatchObject({ routeKey: 3, id: null });
    const saved = routeOf({ kind: 'existing', id: 'abc', from: null }, { key: 3, id: 'abc' });
    expect(saved).toMatchObject({ routeKey: 3, id: 'abc', bound: true });
  });
  it('another doc is its own route', () => {
    expect(
      routeOf({ kind: 'existing', id: 'xyz', from: null }, { key: 3, id: 'abc' }),
    ).toMatchObject({
      routeKey: 'xyz',
      bound: false,
    });
  });
});
