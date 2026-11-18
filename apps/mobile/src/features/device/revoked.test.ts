import { beforeEach, describe, expect, it, vi } from 'vitest';

const order: string[] = [];
const wipeKeyValue = vi.fn((keep: readonly string[]) => {
  void keep;
  order.push('wipeKeyValue');
});

vi.mock('@cache/core', () => ({
  askDeviceRevoked: vi.fn(),
  localDeviceId: vi.fn(),
  wipeIfRevoked: vi.fn(),
}));
vi.mock('../../native/cacheDir', () => ({ wipeCacheDir: () => order.push('wipeCacheDir') }));
vi.mock('../../native/storage', () => ({
  keyValue: { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn() },
  wipeKeyValue: (keep: readonly string[]) => wipeKeyValue(keep),
}));
vi.mock('../../lib/timedFetch', () => ({ serverFetch: vi.fn() }));
vi.mock('../connect/sessionStore', () => ({ sessionStore: { set: vi.fn() } }));
const forgetSync = vi.fn(() => {
  order.push('forgetSync');
});
vi.mock('../sync/syncInstance', () => ({ forgetSync: () => forgetSync() }));
vi.mock('./deviceState', () => ({ deviceStore: { set: vi.fn() } }));

import { keyValue } from '../../native/storage';
import { wipeThisPhone } from './revoked';

describe('wipeThisPhone', () => {
  beforeEach(() => {
    order.length = 0;
    wipeKeyValue.mockClear();
    vi.mocked(keyValue.removeItem).mockClear();
  });

  it('still wipes the key-value store and the cache dir when forgetSync throws, and keeps the marker', () => {
    forgetSync.mockImplementationOnce(() => {
      order.push('forgetSync');
      throw new Error('stop failed');
    });
    expect(() => wipeThisPhone(true)).toThrow('stop failed');
    expect(order).toEqual(['forgetSync', 'wipeKeyValue', 'wipeCacheDir']);
    expect(keyValue.removeItem).not.toHaveBeenCalled();
  });

  it('revokes the copy key (forgetSync) before the key-value wipe starts', () => {
    wipeThisPhone(true);
    expect(order).toEqual(['forgetSync', 'wipeKeyValue', 'wipeCacheDir']);
  });

  it('has already revoked the copy key when the key-value wipe throws', () => {
    wipeKeyValue.mockImplementationOnce(() => {
      order.push('wipeKeyValue');
      throw new Error('secure store failed');
    });
    expect(() => wipeThisPhone(true)).toThrow('secure store failed');
    expect(order).toEqual(['forgetSync', 'wipeKeyValue']);
  });
});
