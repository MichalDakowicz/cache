import { ApiError } from '@cache/core';
import { describe, expect, it } from 'vitest';
import { LocalError } from '../sync/localError';
import { failKind } from './saveToast';

describe('failKind', () => {
  it('tells a failure of this device apart from the network and the server', () => {
    expect(failKind(new LocalError(new Error('quota')))).toBe('local');
    expect(failKind(new TypeError('offline'))).toBe('transient');
    expect(failKind(new ApiError('bad', 400, 'x'))).toBe('permanent');
  });
});
