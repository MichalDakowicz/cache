import { ApiError } from '@cache/core';
import { describe, expect, it, vi } from 'vitest';
import { toast as toastFn } from '../../lib/toast';
import { LocalError } from '../sync/localError';
import { failKind, toastSaveFailure } from './saveToast';

vi.mock('../../lib/toast', () => ({ toast: vi.fn() }));
const toast = vi.mocked(toastFn);

describe('failKind', () => {
  it('tells a failure of this device apart from the network and the server', () => {
    expect(failKind(new LocalError(new Error('quota')))).toBe('local');
    expect(failKind(new TypeError('offline'))).toBe('transient');
    expect(failKind(new ApiError('bad', 400, 'x'))).toBe('permanent');
  });
});

describe('toastSaveFailure', () => {
  it('offers Copy on a final refusal when there is text to copy', () => {
    const copy = vi.fn();
    toastSaveFailure('permanent', copy);
    const [text, options] = toast.mock.calls.at(-1) ?? [];
    expect(text).toBe("Couldn't save. Copy your text.");
    expect(options?.action?.label).toBe('Copy');
    options?.action?.run();
    expect(copy).toHaveBeenCalledOnce();
  });

  it('offers nothing to copy for the other failures', () => {
    toastSaveFailure('permanent');
    expect(toast.mock.calls.at(-1)?.[1]).toBeUndefined();
    toastSaveFailure('local', () => undefined);
    expect(toast.mock.calls.at(-1)?.[1]).toBeUndefined();
    toastSaveFailure('transient', () => undefined);
    expect(toast.mock.calls.at(-1)?.[0]).toBe('Could not reach the server');
  });
});
