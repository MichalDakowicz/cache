import { describe, expect, it } from 'vitest';
import {
  EMPTY_RESEARCH,
  researchFacts,
  researchSteps,
  viewFromFacts,
  type ResearchView,
} from './researchSteps';
import type { ResearchFacts } from './sources';
import type { AnySource } from './sources';

const note = (n: number, id: string, title: string): AnySource => ({
  n,
  kind: 'note',
  id,
  title,
  heading: '',
  snippet: '',
  line: null,
});
const NOTES = [note(1, 'a', 'NAS'), note(2, 'b', 'NAS disks'), note(3, 'c', 'Supabase')];

const view = (over: Partial<ResearchView>): ResearchView => ({ ...EMPTY_RESEARCH, ...over });
interface Opts {
  running?: boolean;
  sources?: AnySource[] | null;
}
const steps = (research: ResearchView, opts: Opts = {}) =>
  researchSteps({
    searched: 12,
    sources: opts.sources === undefined ? NOTES : opts.sources,
    writing: null,
    running: opts.running ?? false,
    research,
  });
const texts = (s: ReturnType<typeof steps>) => s.map((x) => `${x.kind}:${x.text}`);
const facts = (over: Partial<ResearchFacts>): ResearchFacts => ({
  queries: ['a'],
  tried: 0,
  announced: 0,
  read: 0,
  reported: false,
  hosts: [],
  webOff: false,
  searchFailed: false,
  ...over,
});

describe('notes step', () => {
  it('names the first three notes, then how many more', () => {
    expect(steps(view({})).map((s) => s.text)).toEqual([
      'Read your notes: NAS, NAS disks, Supabase',
    ]);
    const many = [...NOTES, note(4, 'd', 'D'), note(5, 'e', 'E')];
    expect(steps(view({}), { sources: many })[0]?.text).toBe(
      'Read your notes: NAS, NAS disks, Supabase, 2 more',
    );
  });

  it('counts several passages of one note once', () => {
    const twice = [note(1, 'a', 'NAS'), note(1, 'a', 'NAS')];
    expect(steps(view({}), { sources: twice })[0]?.text).toBe('Read your notes: NAS');
  });

  it('is the miss step when nothing matched, and the spinner while waiting', () => {
    expect(texts(steps(view({}), { sources: [] }))).toEqual(['miss:Nothing in your notes matched']);
    expect(texts(steps(view({}), { sources: null, running: true }))).toEqual([
      'now:Searched 12 notes and docs',
    ]);
  });
});

describe('web steps', () => {
  it('says the web is off', () => {
    expect(texts(steps(view({ webOff: true })))).toContain('miss:Web access is off');
  });

  it('shows the latest query live, then folds the queries', () => {
    const live = steps(view({ queries: ['raid', 'raid vs backup'] }), { running: true });
    expect(live[1]).toMatchObject({
      key: 'search',
      kind: 'now',
      text: 'Searching the web through SearXNG · “raid vs backup”',
    });
    const reading = view({ queries: ['a', 'b', 'c'], reading: { total: 2, hosts: [] } });
    expect(steps(reading, { running: true })[1]).toMatchObject({
      key: 'search',
      kind: 'done',
      text: 'Searched the web through SearXNG · 3 queries',
      queries: ['a', 'b', 'c'],
    });
  });

  it('uses the singular for one query and one page', () => {
    const s = steps(
      view({ queries: ['one'], read: { tried: 1, total: 1, count: 1, hosts: ['a.com'] } }),
    );
    expect(s[1]?.text).toBe('Searched the web through SearXNG · 1 query');
    expect(s[2]?.text).toBe('Read 1 page · a.com');
  });

  it('says SearXNG could not be reached and nothing else about the web', () => {
    expect(texts(steps(view({ queries: ['q'], searchFailed: true })))).toEqual([
      'done:Read your notes: NAS, NAS disks, Supabase',
      "miss:Couldn't reach SearXNG",
    ]);
  });

  it('reads pages live, with the first two hosts then the rest', () => {
    const many = view({
      queries: ['q'],
      reading: { total: 8, hosts: ['a.com', 'b.org', 'c.net'] },
    });
    expect(steps(many, { running: true })[2]).toMatchObject({
      key: 'read',
      kind: 'now',
      text: 'Reading 8 pages · a.com, b.org, 6 more',
    });
    const one = view({ queries: ['q'], reading: { total: 1, hosts: ['a.com'] } });
    expect(steps(one, { running: true })[2]?.text).toBe('Reading 1 page · a.com');
  });

  it('reports pages read: all, some, none, or no results', () => {
    const hosts = ['backblaze.com', 'wiki.archlinux.org', 'c.net'];
    const read = (total: number, count: number, tried = total) =>
      steps(view({ queries: ['q'], read: { tried, total, count, hosts: count ? hosts : [] } }))[2];
    expect(read(5, 5)).toMatchObject({
      kind: 'done',
      text: 'Read 5 pages · backblaze.com, wiki.archlinux.org, 3 more',
    });
    expect(read(8, 3)).toMatchObject({
      kind: 'done',
      text: 'Read 3 of 8 pages · backblaze.com, wiki.archlinux.org, 1 more',
    });
    expect(read(8, 0)).toMatchObject({ kind: 'miss', text: 'Read 0 of 8 pages' });
    expect(read(0, 0)).toMatchObject({ kind: 'miss', text: 'Nothing on the web matched' });
  });

  it('counts against the pages announced, not the spare candidates tried', () => {
    const run = (total: number, count: number, tried: number) =>
      steps(view({ queries: ['q'], read: { tried, total, count, hosts: ['a.com'] } }))[2]?.text;
    expect(run(8, 7, 12)).toBe('Read 7 of 8 pages · a.com, 6 more');
    expect(run(8, 8, 12)).toBe('Read 8 pages · a.com, 7 more');
    expect(run(8, 0, 12)).toBe('Read 0 of 8 pages');
    expect(run(1, 0, 1)).toBe('Read 0 of 1 page');
  });

  it('keeps stable keys and ends with the writing step', () => {
    const s = researchSteps({
      searched: 1,
      sources: NOTES,
      writing: 'gemma4:e4b',
      running: true,
      research: view({
        queries: ['q'],
        read: { tried: 1, total: 1, count: 1, hosts: ['a.com'] },
      }),
    });
    expect(s.map((x) => x.key)).toEqual(['notes', 'search', 'read', 'write']);
    expect(s[3]?.text).toBe('Writing · gemma4:e4b');
  });

  it('shows no reading spinner once the run has stopped', () => {
    const stopped = view({ queries: ['q'], reading: { total: 3, hosts: [] } });
    expect(steps(stopped).map((x) => x.key)).toEqual(['notes', 'search']);
  });
});

describe('saved facts', () => {
  it('round-trips what a run saves, without page text', () => {
    const v = view({
      queries: ['a', 'b'],
      reading: { total: 4, hosts: ['x'] },
      read: { tried: 6, total: 4, count: 3, hosts: ['a.com', 'b.org'] },
    });
    const saved = researchFacts(v);
    expect(saved).toEqual({
      queries: ['a', 'b'],
      tried: 6,
      announced: 4,
      read: 3,
      reported: true,
      hosts: ['a.com', 'b.org'],
      webOff: false,
      searchFailed: false,
    });
    expect(viewFromFacts(saved, true).read).toEqual(v.read);
  });

  it('redraws a finished turn from its facts', () => {
    expect(texts(steps(viewFromFacts(facts({}), true)))).toContain(
      'miss:Nothing on the web matched',
    );
    expect(
      texts(
        steps(viewFromFacts(facts({ tried: 5, announced: 5, read: 5, hosts: ['a.com'] }), true)),
      ),
    ).toContain('done:Read 5 pages · a.com, 4 more');
    expect(
      texts(
        steps(viewFromFacts(facts({ tried: 12, announced: 8, read: 7, hosts: ['a.com'] }), true)),
      ),
    ).toContain('done:Read 7 of 8 pages · a.com, 6 more');
  });

  it('keeps "Nothing on the web matched" for a stopped turn whose pages were reported empty', () => {
    expect(texts(steps(viewFromFacts(facts({ reported: true }), false)))).toContain(
      'miss:Nothing on the web matched',
    );
    const stoppedLive = researchFacts(
      view({ queries: ['q'], read: { tried: 0, total: 0, count: 0, hosts: [] } }),
    );
    expect(texts(steps(viewFromFacts(stoppedLive, false)))).toContain(
      'miss:Nothing on the web matched',
    );
  });

  it('records the announced pages of a turn stopped while reading', () => {
    const saved = researchFacts(view({ queries: ['q'], reading: { total: 6, hosts: ['a.com'] } }));
    expect(saved).toMatchObject({ announced: 6, reported: false, tried: 0 });
  });

  it('says nothing about pages for a turn that ended before they were reported', () => {
    expect(steps(viewFromFacts(facts({}), false)).map((s) => s.key)).toEqual(['notes', 'search']);
  });

  it('keeps the web-off and search-failed marks', () => {
    expect(texts(steps(viewFromFacts(facts({ webOff: true, queries: [] }), true)))).toContain(
      'miss:Web access is off',
    );
    expect(texts(steps(viewFromFacts(facts({ searchFailed: true }), true)))).toContain(
      "miss:Couldn't reach SearXNG",
    );
  });
});
