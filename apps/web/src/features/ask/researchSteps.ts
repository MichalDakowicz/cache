import { distinctItems, searchedText, writingText, type Step } from './askSteps';
import type { AnySource, ResearchFacts } from './sources';
import { noteSources } from './sources';

/** What a research turn knows about its web part: built from events live, from saved facts later. */
export interface ResearchView {
  queries: string[];
  webOff: boolean;
  searchFailed: boolean;
  /** Answered on this computer with web access on: the web needs the server. */
  webAway: boolean;
  /** Answered on this computer with a tool server on: tools need the server. */
  toolsAway: boolean;
  /** The pages about to be read; null before the server says so. */
  reading: { total: number; hosts: string[] } | null;
  /** The pages that were read; null until the server reports them. */
  read: { tried: number; total: number; count: number; hosts: string[] } | null;
}

export const EMPTY_RESEARCH: ResearchView = {
  queries: [],
  webOff: false,
  searchFailed: false,
  webAway: false,
  toolsAway: false,
  reading: null,
  read: null,
};

/** The facts a saved turn keeps: counts and hosts, never page text. */
export function researchFacts(view: ResearchView): ResearchFacts {
  return {
    queries: view.queries,
    tried: view.read?.tried ?? 0,
    announced: view.read?.total ?? view.reading?.total ?? 0,
    read: view.read?.count ?? 0,
    reported: view.read !== null,
    hosts: view.read?.hosts ?? [],
    webOff: view.webOff,
    searchFailed: view.searchFailed,
    ...(view.webAway && { webAway: true }),
    ...(view.toolsAway && { toolsAway: true }),
  };
}

/** A reopened turn. One that ended before the pages were reported has nothing to say about them. */
export function viewFromFacts(f: ResearchFacts, finished: boolean): ResearchView {
  const web = !f.webOff && !f.searchFailed && (finished || f.reported || f.tried > 0);
  return {
    queries: f.queries,
    webOff: f.webOff,
    searchFailed: f.searchFailed,
    webAway: f.webAway === true,
    toolsAway: f.toolsAway === true,
    reading: null,
    read: web
      ? { tried: f.tried, total: Math.max(f.announced, f.read), count: f.read, hosts: f.hosts }
      : null,
  };
}

const pages = (n: number): string => `${n} ${n === 1 ? 'page' : 'pages'}`;

/** "a.com, b.org, 6 more": the first two hosts, then how many pages are left over. */
function hostsText(hosts: string[], count: number): string {
  const shown = hosts.slice(0, 2);
  const more = count - shown.length;
  return [...shown, ...(more > 0 ? [`${more} more`] : [])].join(', ');
}

const withHosts = (text: string, hosts: string[], count: number): string =>
  hosts.length ? `${text} · ${hostsText(hosts, count)}` : text;

function notesStep(searched: number | null, sources: AnySource[] | null, running: boolean): Step[] {
  if (!sources) {
    return running && searched !== null
      ? [{ key: 'notes', kind: 'now', text: searchedText(searched) }]
      : [];
  }
  const items = noteSources(sources);
  if (!items.length) return [{ key: 'notes', kind: 'miss', text: 'Nothing in your notes matched' }];
  const seen = new Set<string>();
  const titles: string[] = [];
  for (const s of items) {
    const id = `${s.kind}:${s.id}`;
    if (!seen.has(id)) titles.push(s.title);
    seen.add(id);
  }
  const more = distinctItems(items) - 3;
  const list = [...titles.slice(0, 3), ...(more > 0 ? [`${more} more`] : [])].join(', ');
  return [{ key: 'notes', kind: 'done', text: `Read your notes: ${list}` }];
}

/** On this computer the notes are counted, then read, as in Ask: there is no web part to fold them into. */
function localNotesSteps(searched: number, sources: AnySource[] | null): Step[] {
  const steps: Step[] = [{ key: 'searched', kind: 'done', text: searchedText(searched) }];
  if (!sources) return steps;
  const n = distinctItems(noteSources(sources));
  steps.push(
    n
      ? { key: 'read', kind: 'done', text: `Read ${n} that matched` }
      : { key: 'read', kind: 'miss', text: 'Nothing in your notes matched' },
  );
  return steps;
}

function webSteps(r: ResearchView, running: boolean): Step[] {
  if (r.webAway)
    return [{ key: 'web-away', kind: 'miss', icon: 'globe', text: 'Web needs your server' }];
  if (r.webOff) return [{ key: 'web-off', kind: 'miss', text: 'Web access is off' }];
  if (r.searchFailed) return [{ key: 'search-fail', kind: 'miss', text: "Couldn't reach SearXNG" }];
  const steps: Step[] = [];
  const n = r.queries.length;
  const searching = running && !r.reading && !r.read;
  if (n && searching) {
    const latest = r.queries[n - 1] ?? '';
    steps.push({
      key: 'search',
      kind: 'now',
      text: `Searching the web through SearXNG · “${latest}”`,
    });
  } else if (n) {
    steps.push({
      key: 'search',
      kind: 'done',
      text: `Searched the web through SearXNG · ${n} ${n === 1 ? 'query' : 'queries'}`,
      queries: r.queries,
    });
  }
  if (r.read) {
    const { count, hosts } = r.read;
    const total = Math.max(r.read.total, count);
    if (total === 0) {
      steps.push({ key: 'read', kind: 'miss', text: 'Nothing on the web matched' });
    } else if (count === 0) {
      steps.push({ key: 'read', kind: 'miss', text: `Read 0 of ${pages(total)}` });
    } else {
      const head = count < total ? `Read ${count} of ${pages(total)}` : `Read ${pages(count)}`;
      steps.push({ key: 'read', kind: 'done', text: withHosts(head, hosts, count) });
    }
  } else if (r.reading && running) {
    const { total, hosts } = r.reading;
    steps.push({
      key: 'read',
      kind: 'now',
      text: withHosts(`Reading ${pages(total)}`, hosts, total),
    });
  }
  return steps;
}

interface Input {
  searched: number | null;
  /** Notes and web pages together; null until the server has said what matched. */
  sources: AnySource[] | null;
  writing: string | null;
  running: boolean;
  research: ResearchView;
  /** The tool steps, after the web ones. */
  tools?: Step[];
  /** Being written on this computer. */
  local?: boolean;
}

/** The steps of a research turn: notes, the web, then who is writing. */
export function researchSteps({
  searched,
  sources,
  writing,
  running,
  research,
  tools = [],
  local = false,
}: Input): Step[] {
  const steps = [
    ...(local && searched !== null
      ? localNotesSteps(searched, sources)
      : notesStep(searched, sources, running)),
    ...webSteps(research, running),
    ...(research.toolsAway
      ? [
          {
            key: 'tools-away',
            kind: 'miss' as const,
            icon: 'close' as const,
            text: 'Tools need your server',
          },
        ]
      : []),
    ...tools,
  ];
  if (running && writing)
    steps.push({ key: 'write', kind: 'now', text: writingText(writing, local) });
  return steps;
}
