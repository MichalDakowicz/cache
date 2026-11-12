import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DB_MARGIN_MS,
  REQUEST_BUDGET_MS,
  classifyEmbedFailure,
  deadlineFrom,
  ollamaDeadline,
  startedWithFullBudget,
} from '../../../supabase/functions/ai/budget';
import {
  embedBatches,
  embedQuery,
  firstWithin,
  warmModel,
} from '../../../supabase/functions/ai/embed';
import { keepAlive } from '../../../supabase/functions/ai/runtime';
import { sweep, type Step } from '../../../supabase/functions/ai/sweep';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const never = () => false;

// Same shape as the HttpError the function throws for an unreachable Ollama.
class GoneError extends Error {
  readonly status = 503;
}

describe('catch-up policy', () => {
  it('does not count zero-piece rows as embedded and still ends', async () => {
    const out = await sweep(['a', 'b', 'c'], async (r) => ({ skipped: r !== 'b' }), never);
    expect(out).toBe(1);
  });

  it('goes on after a row fails and keeps counting', async () => {
    const seen: string[] = [];
    const step = async (r: string): Promise<Step> => {
      seen.push(r);
      return r === 'bad' ? 'failed' : { skipped: false };
    };
    expect(await sweep(['a', 'bad', 'c'], step, never)).toBe(2);
    expect(seen).toEqual(['a', 'bad', 'c']);
  });

  it('answers 503 when Ollama is gone before anything was embedded, stops quietly after', async () => {
    const down = async (): Promise<Step> => {
      throw new GoneError();
    };
    await expect(sweep(['a'], down, never)).rejects.toMatchObject({ status: 503 });
    let n = 0;
    const later = async (): Promise<Step> => {
      if (n++ === 0) return { skipped: false };
      throw new GoneError();
    };
    expect(await sweep(['a', 'b', 'c'], later, never)).toBe(1);
  });

  it('lets other errors through', async () => {
    const boom = async (): Promise<Step> => {
      throw Object.assign(new Error('x'), { status: 500, log: '42P01' });
    };
    await expect(sweep(['a'], boom, never)).rejects.toMatchObject({ log: '42P01' });
  });

  it('stops before a row once time is up', async () => {
    const seen: string[] = [];
    let checks = 0;
    const step = async (r: string): Promise<Step> => {
      seen.push(r);
      return { skipped: false };
    };
    expect(await sweep(['a', 'b', 'c'], step, () => checks++ >= 1)).toBe(1);
    expect(seen).toEqual(['a']);
  });

  it('stops at an abandoned row without counting it', async () => {
    const seen: string[] = [];
    const step = async (r: string): Promise<Step> => {
      seen.push(r);
      return r === 'b' ? null : { skipped: false };
    };
    expect(await sweep(['a', 'b', 'c'], step, never)).toBe(1);
    expect(seen).toEqual(['a', 'b']);
  });
});

describe('time budget', () => {
  it('sets the deadline about 60 s after the start, inside a 100 s proxy', () => {
    expect(REQUEST_BUDGET_MS).toBe(60_000);
    expect(deadlineFrom(5)).toBe(60_005);
    expect(ollamaDeadline(60_005)).toBe(60_005 - DB_MARGIN_MS);
    expect(DB_MARGIN_MS).toBe(5_000);
  });

  it('knows a row that started with nearly the whole budget', () => {
    expect(startedWithFullBudget(59_000)).toBe(true);
    expect(startedWithFullBudget(20_000)).toBe(false);
  });

  it('classifies embed failures: out of time, Ollama unusable, or just this row', () => {
    expect(classifyEmbedFailure(true, 200)).toBe('abandon');
    expect(classifyEmbedFailure(false, null)).toBe('down');
    for (const s of [200, 204, 400, 413, 422]) expect(classifyEmbedFailure(false, s)).toBe('row');
    for (const s of [401, 404, 429, 500, 503]) expect(classifyEmbedFailure(false, s)).toBe('down');
  });

  it('cuts an Ollama call at the time left, not at its own cap', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ embeddings: [] })),
    );
    const spy = vi.spyOn(globalThis, 'setTimeout');
    await embedBatches('http://ollama', 'm', ['a'], Date.now() + 3_000);
    const ms = spy.mock.calls.map((c) => c[1]).filter((v): v is number => typeof v === 'number');
    spy.mockRestore();
    expect(Math.max(...ms)).toBeLessThanOrEqual(3_000);
  });

  it('sends nothing once the deadline has passed', async () => {
    const fetchMock = vi.fn(async () => Response.json({ embeddings: [] }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await embedBatches('http://ollama', 'm', ['a'], Date.now() - 1)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('abandons between batches when the deadline hits mid-row', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const deadline = Date.now() + 10_000;
    let calls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        if (++calls === 1) vi.setSystemTime(deadline + 1);
        return Response.json({ embeddings: [] });
      }),
    );
    const inputs = Array.from({ length: 40 }, (_, i) => `t${i}`);
    expect(await embedBatches('http://ollama', 'm', inputs, deadline)).toBeNull();
    expect(calls).toBe(1);
  });
});

describe('warm model', () => {
  it('asks Ollama to keep the model for 30 minutes on every embed call', async () => {
    const bodies: Record<string, unknown>[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_u: string, init: { body: string }) => {
        bodies.push(JSON.parse(init.body) as Record<string, unknown>);
        return Response.json({ embeddings: [[0]] });
      }),
    );
    await embedBatches('http://ollama', 'm', ['a'], Date.now() + 5000);
    await embedQuery('http://ollama', 'm', 'q', 800, () => {});
    await warmModel('http://ollama', 'm');
    expect(bodies).toHaveLength(3);
    for (const b of bodies) expect(b.keep_alive).toBe('30m');
  });

  it('gives up waiting on a slow query embed without aborting the request', async () => {
    vi.useFakeTimers();
    let signal: AbortSignal | undefined;
    let finish: (r: Response) => void = () => {};
    vi.stubGlobal(
      'fetch',
      vi.fn((_u: string, init: { signal: AbortSignal }) => {
        signal = init.signal;
        return new Promise<Response>((resolve) => {
          finish = resolve;
        });
      }),
    );
    const kept: Promise<unknown>[] = [];
    const answer = embedQuery('http://ollama', 'm', 'q', 800, (p: Promise<unknown>) =>
      kept.push(p),
    );
    await vi.advanceTimersByTimeAsync(801);
    expect(await answer).toBeNull();
    expect(signal?.aborted).toBe(false);
    expect(kept).toHaveLength(1);
    finish(Response.json({ embeddings: [[1]] }));
    await expect(kept[0]).resolves.toEqual({ embeddings: [[1]] });
  });

  it('firstWithin answers null on a timeout or a failure and the value otherwise', async () => {
    vi.useFakeTimers();
    expect(await firstWithin(Promise.resolve(3), 10)).toBe(3);
    expect(await firstWithin(Promise.reject(new Error('x')), 10)).toBeNull();
    const slow = firstWithin(new Promise(() => {}), 10);
    await vi.advanceTimersByTimeAsync(11);
    expect(await slow).toBeNull();
  });

  it('keepAlive hands work to the runtime when there is one and swallows failures', async () => {
    const waitUntil = vi.fn();
    vi.stubGlobal('EdgeRuntime', { waitUntil });
    keepAlive(Promise.reject(new Error('x')));
    expect(waitUntil).toHaveBeenCalledTimes(1);
    await expect(waitUntil.mock.calls[0]![0] as Promise<unknown>).resolves.toBeUndefined();
    vi.unstubAllGlobals();
    expect(() => keepAlive(Promise.reject(new Error('x')))).not.toThrow();
  });
});
