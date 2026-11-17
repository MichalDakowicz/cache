import { describe, expect, it } from 'vitest';
import { ApiError } from '@cache/core';
import { LocalError, local } from '../features/sync/localError';
import { failKind } from './failKind';

describe('failKind', () => {
  it('calls a storage failure local', () => {
    expect(failKind(new LocalError(new Error('disk')))).toBe('local');
  });

  it('calls a final server refusal permanent', () => {
    expect(failKind(new ApiError('no', 403, '42501'))).toBe('permanent');
    expect(failKind(new ApiError('gone', 406, 'PGRST116'))).toBe('permanent');
  });

  it('calls everything worth trying again transient', () => {
    expect(failKind(new ApiError('busy', 429, ''))).toBe('transient');
    expect(failKind(new ApiError('down', 503, ''))).toBe('transient');
    expect(failKind(new Error('who knows'))).toBe('transient');
  });
});

describe('local', () => {
  it('wraps a storage failure', async () => {
    const failure = await local(() => Promise.reject(new Error('disk'))).catch((e: unknown) => e);
    expect(failKind(failure)).toBe('local');
  });

  it('lets a server refusal keep its kind', async () => {
    const refusal = new ApiError('no', 403, '42501');
    const failure = await local(() => Promise.reject(refusal)).catch((e: unknown) => e);
    expect(failure).toBe(refusal);
    expect(failKind(failure)).toBe('permanent');
  });

  it('returns the value', async () => {
    expect(await local(async () => 4)).toBe(4);
  });
});
