import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  catchup: vi.fn(),
  embed: vi.fn(),
  saved: new Set<(table: 'notes' | 'docs', id: string) => void>(),
  enter: new Set<() => void>(),
  leave: new Set<() => void>(),
  phase: 'open',
}));

vi.mock('@cache/core', () => ({
  aiCatchup: h.catchup,
  aiEmbed: h.embed,
  aiWarm: vi.fn(),
  onRowSaved: (cb: (table: 'notes' | 'docs', id: string) => void) => {
    h.saved.add(cb);
    return () => h.saved.delete(cb);
  },
}));
vi.mock('../lock/lockStore', () => ({
  lockState: () => ({ phase: h.phase }),
  onEnterOpen: (cb: () => void) => {
    h.enter.add(cb);
    return () => h.enter.delete(cb);
  },
  onLeaveOpen: (cb: () => void) => {
    h.leave.add(cb);
    return () => h.leave.delete(cb);
  },
}));

import { startAiIndexing } from './aiIndexing';

const online = new Set<() => void>();

beforeEach(() => {
  h.phase = 'locked';
  h.catchup.mockResolvedValue({ embedded: 0, remaining: 0 });
  h.embed.mockResolvedValue({ chunks: 1, skipped: false });
  vi.stubGlobal('navigator', { onLine: true });
  vi.stubGlobal('window', {
    addEventListener: (_e: string, cb: () => void) => online.add(cb),
    removeEventListener: (_e: string, cb: () => void) => online.delete(cb),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.clearAllMocks();
  online.clear();
});

describe('startAiIndexing', () => {
  it('starts a catch-up when the app becomes open', async () => {
    const stop = startAiIndexing();
    expect(h.catchup).not.toHaveBeenCalled();
    h.phase = 'open';
    h.enter.forEach((cb) => cb());
    await vi.waitFor(() => expect(h.catchup).toHaveBeenCalledTimes(1));
    stop();
  });

  it('starts a catch-up at once when it is already open, and again when back online', async () => {
    h.phase = 'open';
    const stop = startAiIndexing();
    await vi.waitFor(() => expect(h.catchup).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 0));
    online.forEach((cb) => cb());
    await vi.waitFor(() => expect(h.catchup).toHaveBeenCalledTimes(2));
    stop();
  });

  it('embeds a saved row once it has been quiet, and drops what waits when the app locks', async () => {
    vi.useFakeTimers();
    h.phase = 'open';
    const stop = startAiIndexing();
    h.saved.forEach((cb) => cb('notes', 'n1'));
    h.saved.forEach((cb) => cb('docs', 'd1'));
    h.leave.forEach((cb) => cb());
    await vi.advanceTimersByTimeAsync(60_000);
    expect(h.embed).not.toHaveBeenCalled();
    h.saved.forEach((cb) => cb('docs', 'd2'));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(h.embed).toHaveBeenCalledWith('doc', 'd2');
    stop();
  });

  it('unsubscribes everything when stopped', async () => {
    vi.useFakeTimers();
    h.phase = 'open';
    const stop = startAiIndexing();
    h.saved.forEach((cb) => cb('notes', 'n1'));
    stop();
    expect(h.saved.size + h.enter.size + h.leave.size + online.size).toBe(0);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(h.embed).not.toHaveBeenCalled();
  });
});
