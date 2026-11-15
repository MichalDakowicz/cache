import type { SyncEngine } from '@cache/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const core = vi.hoisted(() => ({
  dropLocalVectors: vi.fn(async () => undefined),
  readOwnOllama: vi.fn(() => ({ on: false })),
  subscribeOwn: vi.fn(() => () => undefined),
  runVectorSync: vi.fn(async () => null),
  pruneVectors: vi.fn(async () => 0),
  onRowSaved: vi.fn(() => () => undefined),
}));
vi.mock('@cache/core', async (orig) => ({ ...(await orig<object>()), ...core }));
vi.mock('../lock/lockStore', () => ({
  lockState: () => ({ phase: 'open' }),
  onEnterOpen: vi.fn(() => () => undefined),
}));
vi.mock('../sync/pulled', () => ({ onPulled: vi.fn(() => () => undefined) }));
vi.mock('./ownStatus', () => ({
  refreshOwn: async () => ({ state: 'ready' }),
  refreshReady: async () => undefined,
  setSyncProgress: vi.fn(),
}));

import { requestVectorSync, startOwnVectors } from './ownVectors';

const engine = { subscribe: () => () => undefined } as unknown as SyncEngine;

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('window', { addEventListener: vi.fn(), removeEventListener: vi.fn() });
  vi.stubGlobal('navigator', { onLine: true });
  core.readOwnOllama.mockReturnValue({ on: false });
});

describe('own vectors', () => {
  it('removes the vectors on start when the setting is off, however it got turned off', async () => {
    const stop = startOwnVectors(engine);
    await vi.waitFor(() => expect(core.dropLocalVectors).toHaveBeenCalled());
    expect(core.runVectorSync).not.toHaveBeenCalled();
    stop();
  });

  it('syncs on start when the setting is on, and removes nothing', async () => {
    core.readOwnOllama.mockReturnValue({ on: true });
    const stop = startOwnVectors(engine);
    await vi.waitFor(() => expect(core.runVectorSync).toHaveBeenCalledTimes(1));
    expect(core.dropLocalVectors).not.toHaveBeenCalled();
    stop();
  });

  it('removes the vectors instead of syncing when the setting went off before the pass began', async () => {
    core.readOwnOllama.mockReturnValueOnce({ on: true }).mockReturnValue({ on: false });
    requestVectorSync(0);
    await vi.waitFor(() => expect(core.dropLocalVectors).toHaveBeenCalled());
    expect(core.runVectorSync).not.toHaveBeenCalled();
  });
});
