import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAX_ASK_BODY, parseNewRequest } from '../../../supabase/functions/ai/askRequest';
import { fitPieces, planWindow, sourceChars } from '../../../supabase/functions/ai/askText';
import { readCapped } from '../../../supabase/functions/ai/body';
import * as lib from '../../../supabase/functions/ai/lib';
import { escapeMarkup } from '../../../supabase/functions/ai/prompt';
import { StreamError, sseResponse } from '../../../supabase/functions/ai/sse';

describe('request size', () => {
  it('accepts the largest request the field caps allow, within the body limit', () => {
    const turn = { q: 'q'.repeat(4000), a: 'a'.repeat(8000) };
    const body = {
      op: 'ask',
      mode: 'ask',
      q: 'x'.repeat(4000),
      history: new Array(6).fill(turn),
      about: { text: 't'.repeat(16000) },
    };
    expect(parseNewRequest(body, lib)).not.toBeNull();
    expect(JSON.stringify(body).length).toBeLessThan(MAX_ASK_BODY);
  });

  it('reads a body up to the limit and gives up past it', async () => {
    const stream = (parts: string[]) =>
      new ReadableStream<Uint8Array>({
        start(c) {
          for (const p of parts) c.enqueue(new TextEncoder().encode(p));
          c.close();
        },
      });
    expect(await readCapped(stream(['{"a":', '"é"}']), 100)).toBe('{"a":"é"}');
    expect(await readCapped(stream(['x'.repeat(60), 'y'.repeat(60)]), 100)).toBeNull();
    expect(await readCapped(null, 100)).toBe('');
  });
});

describe('planWindow', () => {
  // A 4K window keeps 7680 characters for the prompt (2.5 per token, a quarter for the answer),
  // and a context, a source or a turn each add 200 around their text.
  const turns = [1, 2, 3].map((n) => ({ q: `q${n}`.padEnd(100, '.'), a: 'a'.repeat(100) }));
  const len = (s: string) => s.length;
  const escaped = (s: string) => escapeMarkup(s).length;

  it('keeps everything when it fits and gives the sources the rest', () => {
    const w = planWindow(32, 1000, 'about', turns, 1000, len);
    expect(w.aboutText).toBe('about');
    expect(w.history).toEqual(turns);
    expect(w.sourceChars).toBe(61440 - 1000 - (5 + 200) - 3 * 600);
  });

  it('reserves half for the sources, then trims the context and drops the oldest turns', () => {
    const tight = planWindow(4, 7680 - 700, 'c'.repeat(5000), turns, 5000, len);
    expect(tight.aboutText).toHaveLength(150);
    expect(tight.history).toEqual([]);
    expect(tight.sourceChars).toBe(350);

    const some = planWindow(4, 7680 - 2500, 'c'.repeat(50), turns, 5000, len);
    expect(some.aboutText).toHaveLength(50);
    expect(some.history).toEqual([turns[2]]);
    expect(some.sourceChars).toBe(1650);

    const old = planWindow(4, 7680 - 2500, null, turns, 5000, len);
    expect(old.history).toEqual([turns[1], turns[2]]);
    expect(old.sourceChars).toBe(1300);
  });

  it('reserves only as much as the sources need', () => {
    expect(planWindow(4, 7680 - 700, null, [], 100, len)).toEqual({
      aboutText: null,
      history: [],
      sourceChars: 700,
    });
    const w = planWindow(4, 7680 - 700, null, turns, 100, len);
    expect(w.history).toEqual([turns[2]]);
    expect(w.sourceChars).toBe(100);
  });

  it('measures context after escaping', () => {
    const w = planWindow(4, 7680 - 1500, '<'.repeat(500), [], 5000, escaped);
    expect(w.aboutText).toHaveLength(137);
    expect(escaped(w.aboutText!)).toBeLessThanOrEqual(550);
  });

  it('never goes below zero when the question alone fills the window', () => {
    expect(planWindow(4, 100000, 'x', turns, 500, len)).toEqual({
      aboutText: null,
      history: [],
      sourceChars: 0,
    });
  });
});

describe('fitPieces', () => {
  const p = (content: string, id = 'a') => ({
    kind: 'note' as const,
    id,
    title: 'T',
    heading: '',
    content,
    chunk: 0,
    score: 1,
  });
  const len = (s: string) => s.length;

  it('counts the source wrapper once per item and cuts the last piece to fit', () => {
    const long = p('x'.repeat(1000));
    expect(fitPieces([long, long, long], 2500, len).map((x) => x.content.length)).toEqual([
      1000, 1000, 300,
    ]);
    expect(fitPieces([long, long], 1100, len).map((x) => x.content.length)).toEqual([900]);
    expect(fitPieces([long, p('y'.repeat(1000), 'b')], 1500, len)).toHaveLength(1);
    expect(sourceChars([long, long, p('z', 'b')], len)).toBe(200 + 1000 + 1000 + 200 + 1);
  });

  it('measures after escaping', () => {
    const lt = p('<'.repeat(100));
    expect(fitPieces([lt], 600, (s) => escapeMarkup(s).length)[0]!.content).toHaveLength(100);
    expect(fitPieces([lt], 599, (s) => escapeMarkup(s).length)[0]!.content).toHaveLength(99);
  });
});

describe('sseResponse', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const cap = { ms: 1000, event: { t: 'error', code: 'timeout' } };
  const hang = (signal: AbortSignal) =>
    new Promise<void>((_, reject) =>
      signal.addEventListener('abort', () => reject(new Error('x'))),
    );
  const quiet = () => vi.spyOn(console, 'error').mockImplementation(() => {});

  async function text(res: Response, during: () => Promise<void>): Promise<string> {
    const reader = res.body!.getReader();
    const dec = new TextDecoder();
    let out = '';
    const reading = (async () => {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return;
        out += dec.decode(value);
      }
    })();
    await during();
    await reading;
    return out;
  }
  const advance = async (ms: number) => {
    await vi.advanceTimersByTimeAsync(ms);
  };

  it('ends with the cap event, and aborts the run, when the cap passes', async () => {
    vi.useFakeTimers();
    quiet();
    let aborted = false;
    const res = sseResponse({}, 'ask', new AbortController().signal, cap, async (send, signal) => {
      send({ t: 'searched', total: 1 });
      signal.addEventListener('abort', () => (aborted = true));
      await hang(signal);
    });
    const out = await text(res, () => advance(1001));
    expect(out).toBe(
      'data: {"t":"searched","total":1}\n\ndata: {"t":"error","code":"timeout"}\n\n',
    );
    expect(aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('sends the continue event of a pull cap', async () => {
    vi.useFakeTimers();
    quiet();
    const res = sseResponse(
      {},
      'pull',
      new AbortController().signal,
      { ms: 500, event: { t: 'continue' } },
      (_send, signal) => hang(signal),
    );
    expect(await text(res, () => advance(501))).toBe('data: {"t":"continue"}\n\n');
  });

  it('pings while waiting, reports a failure as an error event and clears its timers', async () => {
    vi.useFakeTimers();
    quiet();
    let fail: () => void = () => {};
    const res = sseResponse(
      {},
      'ask',
      new AbortController().signal,
      { ...cap, ms: 60_000 },
      () =>
        new Promise<void>((_, reject) => (fail = () => reject(new StreamError('model_missing')))),
    );
    const out = await text(res, async () => {
      await advance(15_000);
      fail();
    });
    expect(out).toBe(': ping\n\ndata: {"t":"error","code":"model_missing"}\n\n');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('aborts the run and clears its timers when the reader cancels', async () => {
    vi.useFakeTimers();
    let aborted = false;
    const res = sseResponse({}, 'ask', new AbortController().signal, cap, async (_send, signal) => {
      signal.addEventListener('abort', () => (aborted = true));
      await hang(signal).catch(() => {});
    });
    await res.body!.cancel();
    expect(aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('aborts the run when the request itself is aborted', async () => {
    vi.useFakeTimers();
    const request = new AbortController();
    let aborted = false;
    sseResponse({}, 'ask', request.signal, cap, async (_send, signal) => {
      signal.addEventListener('abort', () => (aborted = true));
      await hang(signal).catch(() => {});
    });
    await advance(0);
    request.abort();
    expect(aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
});
