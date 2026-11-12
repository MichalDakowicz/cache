import { describe, expect, it } from 'vitest';
import { extractParagraphs, extractTitle } from '../../../supabase/functions/_shared/html';
import { guardedGetWith, type GuardDeps } from '../../../supabase/functions/_shared/guardedFetch';
import {
  isBlockedHostname,
  isBlockedIp,
  parseHttpUrl,
} from '../../../supabase/functions/_shared/ssrf';
import { MAX_RESUME, parseNewRequest } from '../../../supabase/functions/ai/askRequest';
import type { Resume } from '../../../supabase/functions/ai/askRequest';
import { cut, fitResume, resumeBytes } from '../../../supabase/functions/ai/askText';
import * as lib from '../../../supabase/functions/ai/lib';
import {
  gatherWith,
  readInOrder,
  type GatherDeps,
  type WebResult,
} from '../../../supabase/functions/ai/webText';
import { turnToMarkdown } from '../src/ai/format';

const resumeOf = (over: Partial<Resume> = {}): Resume => ({
  model: 'fake-chat',
  contextK: 8,
  think: 'off',
  sources: [{ n: 1, kind: 'note', title: 'T', host: '', text: 'text' }],
  history: [],
  context: null,
  ...over,
});
const ask = (resume: unknown) =>
  parseNewRequest({ op: 'ask', mode: 'research', q: 'q', resume }, lib);

describe('resume sizing', () => {
  it('parses a resume whose 400-character note title was cut to 300', () => {
    const title = 'x'.repeat(400);
    const source = { n: 1, kind: 'note' as const, title, host: '', text: 't' };
    expect(ask(resumeOf({ sources: [source] }))).toBeNull();
    expect(ask(resumeOf({ sources: [{ ...source, title: cut(title, 300) }] }))).not.toBeNull();
    expect(cut(`${'a'.repeat(299)}😀`, 300)).toBe('a'.repeat(299));
  });

  it('drops the oldest history, then the context, and refuses what still cannot fit', () => {
    const turn = (c: string) => ({ q: c, a: c.repeat(100) });
    const r = resumeOf({
      history: [turn('a'), turn('b'), turn('c')],
      context: 'ctx'.repeat(50),
    });
    const full = resumeBytes(r);
    const noOldest = fitResume(r, full - 1);
    expect(noOldest?.history.map((t) => t.q)).toEqual(['b', 'c']);
    expect(noOldest?.context).not.toBeNull();
    const noHistory = fitResume(r, resumeBytes({ ...r, history: [] }));
    expect(noHistory).toMatchObject({ history: [], context: r.context });
    const noContext = fitResume(r, resumeBytes({ ...r, history: [], context: null }));
    expect(noContext).toMatchObject({ history: [], context: null });
    expect(fitResume(r, 10)).toBeNull();
  });

  it('measures a CJK-heavy resume in bytes', () => {
    const text = '漢'.repeat(60_000);
    const r = resumeOf({ sources: [{ n: 1, kind: 'note', title: 'T', host: '', text }] });
    expect(JSON.stringify(r).length).toBeLessThan(MAX_RESUME);
    expect(resumeBytes(r)).toBeGreaterThan(MAX_RESUME);
    expect(fitResume(r, MAX_RESUME)).toBeNull();
    expect(ask(r)).toBeNull();
  });
});

describe('hostile pages stay linear', () => {
  const big = (piece: string) => piece.repeat(Math.ceil((256 * 1024) / piece.length));
  const timeIt = (f: () => unknown): number => {
    const t = performance.now();
    f();
    return performance.now() - t;
  };

  it.each(['<!--', '<nav', '<main>', '<script>', '<p<p<p', '<nav ', '<!-- <nav> '])(
    'extracts 256 KB of %s quickly',
    (piece) => {
      expect(timeIt(() => extractParagraphs(big(piece)))).toBeLessThan(200);
    },
  );

  it.each(['<meta ', '<title>', '<meta property="og:title" ', '<title', '</title '])(
    'finds a title in 256 KB of %s quickly',
    (piece) => {
      expect(timeIt(() => extractTitle(big(piece)))).toBeLessThan(200);
    },
  );

  it('still reads the normal cases', () => {
    expect(extractTitle('<p>x</p><title>  A &amp; B </title>')).toBe('A & B');
    expect(extractTitle('<title>No close <title>x</title>')).toBe('No close <title>x');
    expect(extractParagraphs('<!doctype html><p>one</p><!-- <p>no</p> --><p>two</p>')).toEqual([
      'one',
      'two',
    ]);
    expect(extractParagraphs('<nav>a<nav>b</nav>kept</nav>after')).toEqual(['keptafter']);
    expect(extractParagraphs('<svg/><p>kept</p>')).toEqual(['kept']);
    expect(extractParagraphs('1 < 2 and <b>bold</b>')).toEqual(['1 < 2 and bold']);
  });
});

describe('NAT64 local-use prefix', () => {
  it('is refused whole, like the other special ranges', () => {
    expect(isBlockedIp('64:ff9b:1::1')).toBe(true);
    expect(isBlockedIp('64:ff9b:1:ffff::8.8.8.8')).toBe(true);
    expect(isBlockedIp('64:ff9b::10.0.0.1')).toBe(true);
    expect(isBlockedIp('64:ff9b::808:808')).toBe(false);
  });
});

describe('web titles in markdown links', () => {
  it('lose backslashes and backticks along with brackets', () => {
    const { body } = turnToMarkdown(
      {
        question: 'q',
        answer: '',
        sources: [
          {
            n: 1,
            kind: 'web',
            url: 'https://example.test/',
            host: 'example.test',
            title: 'a\\b`c[d]',
            snippet: '',
          },
        ],
      },
      { title: false, answer: false, markers: false, sources: true },
    );
    expect(body).toBe('## Sources\n- [abcd](https://example.test/) (example.test)');
  });
});

describe('guardedGetWith', () => {
  type Reply = { status?: number; location?: string; type?: string; body?: Uint8Array };
  const text = (s: string) => new TextEncoder().encode(s);
  const setup = (replies: Record<string, Reply>, dns: Record<string, string[]> = {}) => {
    const log: string[] = [];
    const resolves: Record<string, number> = {};
    const deps: GuardDeps = {
      fetch: async (url) => {
        log.push(url.href);
        const r = replies[url.href] ?? { status: 404 };
        const headers = new Headers({ 'content-type': r.type ?? 'text/html' });
        if (r.location) headers.set('location', r.location);
        return new Response((r.body ?? text('hello')) as BodyInit, {
          status: r.status ?? 200,
          headers,
        });
      },
      resolveDns: async (host, type) => {
        resolves[host] = (resolves[host] ?? 0) + 1;
        return type === 'A' ? (dns[host] ?? ['93.184.216.34']) : [];
      },
      isBlockedHostname,
      isBlockedIp,
      parseHttpUrl,
    };
    return { deps, log, resolves };
  };
  const opts = {
    ms: 2000,
    maxBytes: 10,
    userAgent: 'fake',
    accept: '*/*',
    wants: (t: string) => /^text\//.test(t),
  };
  const start = new URL('https://example.test/a');

  it('returns a page of a wanted type, cut at the byte cap', async () => {
    const { deps } = setup({ [start.href]: { body: text('0123456789ABCDEF') } });
    const page = await guardedGetWith(start, opts, deps);
    expect(new TextDecoder().decode(page!.bytes)).toBe('0123456789');
  });

  it('gives empty bytes for an unwanted content type', async () => {
    const { deps } = setup({ [start.href]: { type: 'application/pdf' } });
    const page = await guardedGetWith(start, opts, deps);
    expect(page).toMatchObject({ type: 'application/pdf' });
    expect(page!.bytes).toHaveLength(0);
  });

  it('follows three redirects and refuses a fourth', async () => {
    const hop = (n: number) => `https://example.test/${n}`;
    const chain = (len: number) =>
      Object.fromEntries(
        Array.from({ length: len }, (_, i) => [
          i === 0 ? start.href : hop(i),
          i === len - 1 ? {} : { status: 302, location: hop(i + 1) },
        ]),
      );
    expect(await guardedGetWith(start, opts, setup(chain(4)).deps)).not.toBeNull();
    expect(await guardedGetWith(start, opts, setup(chain(5)).deps)).toBeNull();
  });

  it('refuses a redirect to a private host, another port, a credentialed or non-http address', async () => {
    for (const location of [
      'http://127.0.0.1/',
      'https://internal.example.test:8443/',
      'https://user:pw@example.test/',
      'ftp://example.test/',
      'http://localhost/',
    ]) {
      const { deps, log } = setup({ [start.href]: { status: 301, location } });
      expect(await guardedGetWith(start, opts, deps), location).toBeNull();
      expect(log).toEqual([start.href]);
    }
  });

  it('refuses a host that resolves to a private address, before any request', async () => {
    const { deps, log } = setup({}, { 'example.test': ['10.0.0.5'] });
    expect(await guardedGetWith(start, opts, deps)).toBeNull();
    expect(log).toEqual([]);
  });

  it('discards the answer when the host now points somewhere private', async () => {
    const { deps } = setup({ [start.href]: {} });
    let calls = 0;
    deps.resolveDns = async (_h, type) => {
      if (type !== 'A') return [];
      return ++calls > 1 ? ['192.168.0.9'] : ['93.184.216.34'];
    };
    expect(await guardedGetWith(start, opts, deps)).toBeNull();
  });

  it('is null for an error status', async () => {
    const { deps } = setup({ [start.href]: { status: 500 } });
    expect(await guardedGetWith(start, opts, deps)).toBeNull();
  });
});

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
    const deps: GatherDeps<string> = {
      planFirst: async () => plan('a', 'b', 'c', 'd'),
      planMore: async () => plan('e', 'f', 'g'),
      search: async (q) => {
        searched.push(q);
        return found(2, `${q.replace(/\W/g, '')}.example.test`);
      },
      read: async (picks) => ({ pages: picks.map((p) => p.url), tried: picks.length }),
      expired: () => false,
      ...over,
    };
    const out = await gatherWith('the question', deps, (e) => events.push(e));
    return { out, events, searched };
  };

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
