import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAiIndexing } from '../src/ai/indexing';
import { announceSaved } from '../src/sync/saved';

const h = {
  open: false,
  online: true,
  kept: new Set<string>(),
  enter: new Set<() => void>(),
  leave: new Set<() => void>(),
  wake: new Set<() => void>(),
  catchup: vi.fn(),
  embed: vi.fn(),
  indexing: vi.fn(),
};

const set = (s: Set<() => void>) => (cb: () => void) => {
  s.add(cb);
  return () => s.delete(cb);
};

const make = () =>
  createAiIndexing({
    ready: () => h.open && h.online,
    isOpen: () => h.open,
    readRow: async (_table, id) => ({ id, ai_excluded: h.kept.has(id) }),
    onEnterOpen: set(h.enter),
    onLeaveOpen: set(h.leave),
    onWake: set(h.wake),
    setIndexing: h.indexing,
    catchup: h.catchup,
    embed: h.embed,
  });

beforeEach(() => {
  h.open = false;
  h.online = true;
  h.kept.clear();
  h.enter.clear();
  h.leave.clear();
  h.wake.clear();
  h.catchup.mockResolvedValue({ embedded: 0, remaining: 0 });
  h.embed.mockResolvedValue({ chunks: 1, skipped: false });
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('createAiIndexing', () => {
  it('starts a catch-up when the app becomes open', async () => {
    const stop = make().start();
    expect(h.catchup).not.toHaveBeenCalled();
    h.open = true;
    h.enter.forEach((cb) => cb());
    await vi.waitFor(() => expect(h.catchup).toHaveBeenCalledTimes(1));
    stop();
  });

  it('starts a catch-up at once when it is already open, and again when the app wakes', async () => {
    h.open = true;
    const stop = make().start();
    await vi.waitFor(() => expect(h.catchup).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 0));
    h.wake.forEach((cb) => cb());
    await vi.waitFor(() => expect(h.catchup).toHaveBeenCalledTimes(2));
    expect(h.indexing).toHaveBeenCalledWith(true);
    await vi.waitFor(() => expect(h.indexing).toHaveBeenLastCalledWith(false));
    stop();
  });

  it('does not run a catch-up while offline', async () => {
    h.open = true;
    h.online = false;
    const stop = make().start();
    await new Promise((r) => setTimeout(r, 0));
    expect(h.catchup).not.toHaveBeenCalled();
    stop();
  });

  it('runs one catch-up loop at a time', async () => {
    h.open = true;
    let release: () => void = () => undefined;
    h.catchup.mockImplementation(
      () => new Promise((resolve) => (release = () => resolve({ embedded: 0, remaining: 0 }))),
    );
    const indexing = make();
    const first = indexing.startCatchup();
    expect(indexing.startCatchup()).toBe(first);
    await vi.waitFor(() => expect(h.catchup).toHaveBeenCalledTimes(1));
    release();
    await first;
  });

  it('embeds a saved row once it has been quiet, and drops what waits when the app locks', async () => {
    vi.useFakeTimers();
    h.open = true;
    const stop = make().start();
    announceSaved('notes', 'n1');
    announceSaved('docs', 'd1');
    h.leave.forEach((cb) => cb());
    await vi.advanceTimersByTimeAsync(60_000);
    expect(h.embed).not.toHaveBeenCalled();
    announceSaved('docs', 'd2');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(h.embed).toHaveBeenCalledWith('doc', 'd2');
    stop();
  });

  it('never embeds a kept-out row, and embeds it again once it is turned back on', async () => {
    vi.useFakeTimers();
    h.open = true;
    h.kept.add('n1');
    const stop = make().start();
    announceSaved('notes', 'n1');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(h.embed).not.toHaveBeenCalled();
    h.kept.delete('n1');
    announceSaved('notes', 'n1');
    await vi.advanceTimersByTimeAsync(9_000);
    expect(h.embed).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(h.embed).toHaveBeenCalledWith('note', 'n1');
    stop();
  });

  it('unsubscribes everything when stopped', async () => {
    vi.useFakeTimers();
    h.open = true;
    const stop = make().start();
    announceSaved('notes', 'n1');
    stop();
    expect(h.enter.size + h.leave.size + h.wake.size).toBe(0);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(h.embed).not.toHaveBeenCalled();
  });
});
