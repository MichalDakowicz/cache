import type { McpServer } from '@cache/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const core = vi.hoisted(() => ({
  listServers: vi.fn(),
  probeServer: vi.fn(),
  setOnDefault: vi.fn(),
}));
vi.mock('@cache/core', async (orig) => ({ ...(await orig<object>()), ...core }));

import { knownServers, probeDue, reachability, resetProbes, saveToolDefaults } from './toolServers';

const server = (id: string, onDefault = false): McpServer => ({
  id,
  name: id,
  url: 'https://x.test',
  hasToken: false,
  tools: [],
  overrides: {},
  onDefault,
});

beforeEach(() => {
  vi.clearAllMocks();
  resetProbes();
  core.probeServer.mockResolvedValue({ ok: true });
  core.setOnDefault.mockResolvedValue(undefined);
});
afterEach(() => vi.useRealTimers());

describe('saveToolDefaults', () => {
  it('writes nothing, and fails, when the list cannot be read', async () => {
    core.listServers.mockRejectedValue(new Error('offline'));
    await expect(saveToolDefaults(['a'])).rejects.toThrow();
    expect(core.setOnDefault).not.toHaveBeenCalled();
  });

  it('reads the list first when it is not loaded, then saves only what changed', async () => {
    core.listServers.mockResolvedValue([server('a', true), server('b'), server('c')]);
    await saveToolDefaults(['b', 'c']);
    expect(core.setOnDefault.mock.calls).toEqual([
      ['a', false],
      ['b', true],
      ['c', true],
    ]);
    expect(knownServers()?.map((s) => s.onDefault)).toEqual([false, true, true]);
  });
});

describe('probeDue', () => {
  it('probes a server at most once a minute and keeps its status between', async () => {
    vi.useFakeTimers();
    const list = [server('a')];
    await probeDue(list, null);
    await probeDue(list, null);
    expect(core.probeServer).toHaveBeenCalledTimes(1);
    expect(reachability().get('a')).toBe(true);
    vi.advanceTimersByTime(61_000);
    await probeDue(list, null);
    expect(core.probeServer).toHaveBeenCalledTimes(2);
  });
});
