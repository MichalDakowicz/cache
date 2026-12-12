import { describe, expect, it } from 'vitest';
import { ApiError, check, isPermanentError } from './request';

const fail = (status: number, code = '') => new ApiError('x', status, code);

describe('isPermanentError', () => {
  it('retries network errors, auth refreshes, throttling and server errors', () => {
    for (const status of [0, 401, 408, 429, 500, 502, 503]) {
      expect(isPermanentError(fail(status))).toBe(false);
    }
  });

  it('gives up on a missing row, a broken foreign key and other 4xx', () => {
    expect(isPermanentError(fail(406, 'PGRST116'))).toBe(true);
    expect(isPermanentError(fail(0, 'PGRST116'))).toBe(true);
    expect(isPermanentError(fail(409, '23503'))).toBe(true);
    for (const status of [400, 403, 404, 409, 413, 422]) {
      expect(isPermanentError(fail(status))).toBe(true);
    }
  });

  it('retries a transaction Postgres aborted (deadlock, serialization)', () => {
    for (const status of [400, 409, 500]) {
      expect(isPermanentError(fail(status, '40P01'))).toBe(false);
      expect(isPermanentError(fail(status, '40001'))).toBe(false);
    }
  });

  it('treats errors it does not know as worth retrying', () => {
    expect(isPermanentError(new TypeError('Failed to fetch'))).toBe(false);
    expect(isPermanentError('boom')).toBe(false);
  });
});

describe('check', () => {
  it('returns the data, or throws with the status and code', () => {
    expect(check({ data: 1, error: null })).toBe(1);
    const thrown = (() => {
      try {
        check({ data: null, error: { message: 'no row', code: 'PGRST116' }, status: 406 });
      } catch (e) {
        return e;
      }
    })();
    expect(thrown).toMatchObject({ status: 406, code: 'PGRST116' });
    expect(isPermanentError(thrown)).toBe(true);
  });
});
