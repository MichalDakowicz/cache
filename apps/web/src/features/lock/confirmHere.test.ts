import { afterEach, describe, expect, it, vi } from 'vitest';

const { confirm } = vi.hoisted(() => ({
  confirm: vi.fn(async () => ({ result: 'ok', local: false })),
}));
vi.mock('@cache/core', () => ({
  getClient: () => ({ client: true }),
  confirmPasswordOrLocal: confirm,
}));
vi.mock('../sync/syncInstance', () => {
  throw new Error('the sync engine must not be asked whether the server is out of reach');
});

const { checkPasswordHere } = await import('./confirmHere');

describe('the password check of this device', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    confirm.mockClear();
  });

  it.each([
    [false, true],
    [true, false],
    [undefined, false],
  ])('browser onLine=%s: knownOffline=%s', async (onLine, knownOffline) => {
    vi.stubGlobal('navigator', { onLine });
    vi.stubGlobal('localStorage', {});
    await checkPasswordHere('pw');
    expect(confirm).toHaveBeenCalledWith({ client: true }, 'pw', {}, knownOffline);
  });
});
