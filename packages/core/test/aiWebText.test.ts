import { describe, expect, it, vi } from 'vitest';
import {
  mergeResults,
  normalizeUrl,
  parseQueries,
  parseResults,
  pickPages,
  sanitizeQuery,
  SEARCH_ENGINES,
  searchOutcome,
  selectText,
  type WebResult,
} from '../../../supabase/functions/ai/webText';
import { sseResponse } from '../../../supabase/functions/ai/sse';

const result = (url: string, over: Partial<WebResult> = {}): WebResult => {
  const u = new URL(url);
  return {
    url: u.href,
    host: u.hostname.replace(/^www\./, ''),
    title: 'T',
    content: 'C',
    score: null,
    ...over,
  };
};

describe('sanitizeQuery', () => {
  it('makes one trimmed line without control characters', () => {
    expect(sanitizeQuery('  fake\nterm\t\u0007 here‮ ')).toBe('fake term here');
  });
  it('cuts at 200 characters without half of a surrogate pair', () => {
    expect(sanitizeQuery('a'.repeat(300))).toHaveLength(200);
    const cut = sanitizeQuery(`${'a'.repeat(199)}😀`);
    expect(cut).toBe('a'.repeat(199));
  });
});

describe('parseQueries', () => {
  it('keeps at most max distinct queries, cleaned', () => {
    const json = JSON.stringify({
      queries: [' one ', 'ONE', '', 'two\nlines', 7, 'three', 'four'],
    });
    expect(parseQueries(json, 3)).toEqual(['one', 'two lines', 'three']);
  });
  it('skips queries that were already run', () => {
    expect(parseQueries('{"queries":["Done","new"]}', 2, ['done'])).toEqual(['new']);
  });
  it('is null for unusable output and empty for an empty list', () => {
    expect(parseQueries('not json', 3)).toBeNull();
    expect(parseQueries('{"queries":"x"}', 3)).toBeNull();
    expect(parseQueries('[]', 3)).toBeNull();
    expect(parseQueries('{"queries":[]}', 3)).toEqual([]);
  });
});

describe('parseResults', () => {
  it('keeps only http(s) results, shaped and cut', () => {
    const payload = {
      results: [
        {
          url: 'https://www.example.test/a',
          title: 'A\u0000 title',
          content: 'x'.repeat(900),
          score: 2.5,
        },
        { url: 'javascript:alert(1)', title: 'bad' },
        { url: 'ftp://example.test/f', title: 'bad' },
        { url: 'https://user:pw@example.test/', title: 'bad' },
        { url: `https://example.test/${'a'.repeat(2100)}`, title: 'long' },
        { url: 'not a url', title: 'bad' },
        { title: 'no url' },
        null,
        { url: 'http://example.test/b', title: 't'.repeat(400), score: 'high' },
      ],
    };
    const out = parseResults(payload);
    expect(out.map((r) => r.url)).toEqual(['https://www.example.test/a', 'http://example.test/b']);
    expect(out[0]).toMatchObject({ host: 'example.test', title: 'A title', score: 2.5 });
    expect(out[0]!.content).toHaveLength(600);
    expect(out[1]!.title).toHaveLength(300);
    expect(out[1]!.score).toBeNull();
  });
  it('is empty for anything else', () => {
    expect(parseResults(null)).toEqual([]);
    expect(parseResults({ results: 'x' })).toEqual([]);
  });
});

describe('merging and picking pages', () => {
  it('treats scheme, www, fragment, trailing slash and tracking parameters as one page', () => {
    const a = normalizeUrl(new URL('https://www.example.test/p/?utm_source=x&a=1#top'));
    const b = normalizeUrl(new URL('http://example.test/p?a=1'));
    expect(a).toBe(b);
  });
  it('dedupes and ranks pages that several queries found first', () => {
    const first = [result('https://a.example.test/1'), result('https://b.example.test/1')];
    const second = [result('https://b.example.test/1/'), result('https://c.example.test/1')];
    expect(mergeResults([first, second]).map((r) => r.host)).toEqual([
      'b.example.test',
      'a.example.test',
      'c.example.test',
    ]);
  });
  it('takes at most two per host and twelve in all', () => {
    const many = Array.from({ length: 5 }, (_, i) => result(`https://one.example.test/${i}`));
    const others = Array.from({ length: 14 }, (_, i) => result(`https://h${i}.example.test/x`));
    const picked = pickPages([...many, ...others]);
    expect(picked).toHaveLength(12);
    expect(picked.filter((r) => r.host === 'one.example.test')).toHaveLength(2);
    expect(picked.map((r) => r.url).slice(0, 3)).toEqual([
      'https://one.example.test/0',
      'https://one.example.test/1',
      'https://h0.example.test/x',
    ]);
  });
});

describe('selectText', () => {
  const paras = [
    'Intro paragraph about nothing in particular, long enough to matter here.',
    'The fake-term widget is calibrated every spring by the owner of the widget.',
    'Unrelated footer text.',
    'Widget calibration needs the fake-term tool.',
  ];
  it('keeps the paragraphs that match the question, in page order', () => {
    const text = selectText(paras, 'widget calibration', 130);
    expect(text).toBe(`${paras[1]}\n\n${paras[3]}`);
  });
  it('keeps the start of the page when nothing matches, within the limit', () => {
    const text = selectText(paras, 'zzz', 4000);
    expect(text.split('\n\n')).toEqual(paras);
    expect(selectText(['x'.repeat(5000)], 'zzz')).toHaveLength(4000);
  });
});

describe('the cap event of sseResponse', () => {
  it('may be a function called when the cap hits', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = sseResponse(
      {},
      'test',
      new AbortController().signal,
      { ms: 10, event: () => ({ t: 'continue', resume: { n: 1 } }) },
      (_send, signal) =>
        new Promise((_resolve, reject) =>
          signal.addEventListener('abort', () => reject(new Error('x'))),
        ),
    );
    const text = await res.text();
    expect(text).toContain('data: {"t":"continue","resume":{"n":1}}');
    expect(text).not.toContain('error');
  });
});

describe('searchOutcome', () => {
  const hit = { url: 'https://example.test/a', title: 'A', content: 'c' };
  it('returns the results when there are some, even with engines down', () => {
    const out = searchOutcome({
      results: [hit],
      unresponsive_engines: [
        ['brave', 'suspended'],
        ['bing', 'timeout'],
      ],
    });
    expect(out).toHaveLength(1);
  });
  it('is a failed search when no results and brave and bing are both unresponsive', () => {
    const down = [
      ['brave', 'Suspended: too many requests'],
      ['bing', 'CAPTCHA'],
      ['wikipedia', 'timeout'],
    ];
    expect(searchOutcome({ results: [], unresponsive_engines: down })).toBeNull();
    expect(
      searchOutcome({
        results: [],
        unresponsive_engines: [
          ['bing', 'access denied'],
          ['Brave', 'timeout'],
        ],
      }),
    ).toBeNull();
  });
  it('is plain no results when an engine that matters answered', () => {
    expect(searchOutcome({ results: [], unresponsive_engines: [['brave', 'suspended']] })).toEqual(
      [],
    );
    expect(
      searchOutcome({ results: [], unresponsive_engines: [['wikipedia', 'timeout']] }),
    ).toEqual([]);
    expect(searchOutcome({ results: [] })).toEqual([]);
    expect(searchOutcome({ results: [], unresponsive_engines: 'x' })).toEqual([]);
  });
  it('asks for the three engines', () => {
    expect(SEARCH_ENGINES).toBe('brave,bing,wikipedia');
  });
});
