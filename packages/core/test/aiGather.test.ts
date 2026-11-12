import { describe, expect, it } from 'vitest';
import {
  gatherWith,
  readInOrder,
  type GatherDeps,
  type WebResult,
} from '../../../supabase/functions/ai/webText';

describe('gatherWith', () => {
  const found = (n: number, host = 'one.example.test'): WebResult[] =>
    Array.from({ length: n }, (_, i) => ({
      url: `https://${host}/${i}`,
      host,
      title: `t${i}`,
      content: 'c',
      score: null,
    }));
  const plan = (...qs: string[]) => JSON.stringify({ queries: qs });
  const run = async (over: Partial<GatherDeps<string>> = {}) => {
    const events: Record<string, unknown>[] = [];
    const searched: string[] = [];
    const waits: number[] = [];
    const deps: GatherDeps<string> = {
      planFirst: async () => plan('a', 'b', 'c', 'd'),
      planMore: async () => plan('e', 'f', 'g'),
      search: async (q) => {
        searched.push(q);
        return found(2, `${q.replace(/\W/g, '')}.example.test`);
      },
      read: async (picks) => ({ pages: picks.map((p) => p.url), tried: picks.length }),
      expired: () => false,
      wait: async (ms) => {
        waits.push(ms);
      },
      ...over,
    };
    const out = await gatherWith('the question', deps, (e) => events.push(e));
    return { out, events, searched, waits };
  };

  it('waits 1.5 s between searches, across both rounds, and not before the first', async () => {
    const { searched, waits } = await run();
    expect(searched).toHaveLength(5);
    expect(waits).toEqual([1500, 1500, 1500, 1500]);
  });

  it('stops searching when the wait ends because time is up or the client left', async () => {
    let gone = false;
    const { searched } = await run({
      wait: async () => {
        gone = true;
      },
      expired: () => gone,
    });
    expect(searched).toEqual(['a']);
  });

  it('runs at most three first queries and two more, five in all', async () => {
    const { searched, events } = await run();
    expect(searched).toEqual(['a', 'b', 'c', 'e', 'f']);
    expect(events.filter((e) => e.t === 'query')).toHaveLength(5);
  });

  it('falls back to the question when the planner is unusable', async () => {
    const { searched } = await run({ planFirst: async () => 'nonsense', planMore: async () => '' });
    expect(searched).toEqual(['the question']);
  });

  it('reports searchfail and skips round two when every search failed', async () => {
    let more = 0;
    const { out, events } = await run({
      search: async () => null,
      planMore: async () => {
        more++;
        return plan('x');
      },
    });
    expect(out).toEqual({ pages: [], tried: 0, failed: true });
    expect(events.map((e) => e.t)).toEqual(['query', 'query', 'query', 'searchfail']);
    expect(more).toBe(0);
  });

  it('skips round two when nothing was found and says nothing was read', async () => {
    let more = 0;
    const { out, events } = await run({
      search: async () => [],
      planMore: async () => {
        more++;
        return '';
      },
    });
    expect(more).toBe(0);
    expect(out).toEqual({ pages: [], tried: 0, failed: false });
    expect(events.some((e) => e.t === 'reading')).toBe(false);
  });

  it('skips round two and later searches once time is up', async () => {
    let now = false;
    const searched: string[] = [];
    const { out } = await run({
      search: async (q) => {
        searched.push(q);
        now = true;
        return found(2, `${q}.example.test`);
      },
      expired: () => now,
    });
    expect(searched).toEqual(['a']);
    expect(out.tried).toBeGreaterThan(0);
  });

  it('reads at most eight pages, two per host, and reports the hosts', async () => {
    const { out, events } = await run({ search: async () => found(5) });
    expect(out.pages).toHaveLength(2);
    expect(events.find((e) => e.t === 'reading')).toEqual({
      t: 'reading',
      total: 2,
      hosts: ['one.example.test'],
    });
  });

  const manyHosts = async () =>
    Array.from({ length: 14 }, (_, i) => ({
      url: `https://h${i}.example.test/`,
      host: `h${i}.example.test`,
      title: 't',
      content: 'c',
      score: null,
    }));

  it('announces the first eight pages but offers twelve candidates to read', async () => {
    let offered = 0;
    const { events } = await run({
      search: manyHosts,
      read: async (picks) => {
        offered = picks.length;
        return { pages: [], tried: picks.length };
      },
    });
    expect(offered).toBe(12);
    const reading = events.find((e) => e.t === 'reading') as { total: number; hosts: string[] };
    expect(reading.total).toBe(8);
    expect(reading.hosts).toHaveLength(8);
  });
});

describe('readInOrder', () => {
  const picks = Array.from({ length: 12 }, (_, i) => ({
    url: `https://h${i}.example.test/`,
    host: `h${i}.example.test`,
    title: 't',
    content: '',
    score: null,
  }));
  const never = () => false;

  it('replaces failed pages with later candidates, in rank order', async () => {
    const out = await readInOrder(
      picks,
      async (r) => (/^h[0-4]\./.test(r.host) ? null : r.host),
      never,
    );
    expect(out.pages).toEqual(picks.slice(5, 12).map((p) => p.host));
    expect(out.tried).toBe(12);
  });

  it('stops starting batches once eight are read and never returns more', async () => {
    let started = 0;
    const out = await readInOrder(
      picks,
      async (r) => {
        started++;
        return r.host;
      },
      never,
    );
    expect(out.pages).toHaveLength(8);
    expect(out.tried).toBe(8);
    expect(started).toBe(8);
  });

  it('never tries more than the candidates and stops when time is up', async () => {
    expect((await readInOrder(picks, async () => null, never)).tried).toBe(12);
    let batches = 0;
    const out = await readInOrder(
      picks,
      async () => null,
      () => batches++ >= 1,
    );
    expect(out.tried).toBe(4);
  });
});
