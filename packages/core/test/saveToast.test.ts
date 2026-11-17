import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../src/request';
import { LocalError, local } from '../src/sync/localError';
import { createSaveToasts, failKind } from '../src/noteWork/saveToast';

describe('failKind', () => {
  it('tells a failure of this device apart from the network and the server', () => {
    expect(failKind(new LocalError(new Error('quota')))).toBe('local');
    expect(failKind(new TypeError('offline'))).toBe('transient');
    expect(failKind(new ApiError('bad', 400, 'x'))).toBe('permanent');
  });

  it('calls a final server refusal permanent and everything worth trying again transient', () => {
    expect(failKind(new ApiError('no', 403, '42501'))).toBe('permanent');
    expect(failKind(new ApiError('gone', 406, 'PGRST116'))).toBe('permanent');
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

  it('lets a server refusal or an ApiError for a missing network keep its kind', async () => {
    const refusal = new ApiError('no', 403, '42501');
    const failure = await local(() => Promise.reject(refusal)).catch((e: unknown) => e);
    expect(failure).toBe(refusal);
    expect(failKind(failure)).toBe('permanent');
    const offline = new ApiError('Failed to fetch', 0, '');
    expect(await local(() => Promise.reject(offline)).catch((e: unknown) => e)).toBe(offline);
  });

  it('wraps a TypeError from the code itself: only an ApiError comes from the server', async () => {
    const bug = new TypeError('x is undefined');
    const failure = await local(() => Promise.reject(bug)).catch((e: unknown) => e);
    expect(failKind(failure)).toBe('local');
    expect((failure as Error).cause).toBe(bug);
  });

  it('returns the value', async () => {
    expect(await local(async () => 4)).toBe(4);
  });
});

describe('createSaveToasts', () => {
  const make = () => {
    const toast = vi.fn();
    return { toast, ...createSaveToasts(toast) };
  };

  it('offers Copy on a final refusal when there is text to copy', () => {
    const { toast, toastSaveFailure } = make();
    const copy = vi.fn();
    toastSaveFailure('permanent', copy);
    const [text, options] = toast.mock.calls.at(-1) ?? [];
    expect(text).toBe("Couldn't save. Copy your text.");
    expect(options?.action?.label).toBe('Copy');
    options?.action?.run();
    expect(copy).toHaveBeenCalledOnce();
  });

  it('offers nothing to copy for the other failures', () => {
    const { toast, toastSaveFailure } = make();
    toastSaveFailure('permanent');
    expect(toast.mock.calls.at(-1)?.[1]).toBeUndefined();
    toastSaveFailure('local', () => undefined);
    expect(toast.mock.calls.at(-1)?.[1]).toBeUndefined();
    toastSaveFailure('transient', () => undefined);
    expect(toast.mock.calls.at(-1)?.[0]).toBe('Could not reach the server');
  });

  it('run tells the user when a write fails and passes a good one through', async () => {
    const { toast, run } = make();
    await run(Promise.resolve());
    expect(toast).not.toHaveBeenCalled();
    await run(Promise.reject(new TypeError('offline')));
    expect(toast).toHaveBeenCalledWith('Could not reach the server');
  });
});
