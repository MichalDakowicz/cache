import type { AnySource, SaveChoice } from './types';

interface AnsweredTurn {
  question: string;
  answer: string;
  sources: AnySource[];
  mode?: 'ask' | 'research';
}

/** [1], [1][2], [1, 2] and [1-3], with the space before them; markdown links like [1](url) stay. */
const MARKERS = /(?:[ \t]*\[\d+(?:\s*[,–-]\s*\d+)*\](?!\())+/g;

export const stripMarkers = (text: string): string => text.replace(MARKERS, '');

/** Only the start of a line is read: the Recent list shows a few words and long lines cost time. */
const LINE_CAP = 400;

const MARKER_GROUP = /([ \t]*)\[(\d{1,3}(?:\s*[,–-]\s*\d{1,3})*)\](?!\()/g;

const MAX_RANGE = 16;
const MAX_NUMBER = 999;
const isNumber = (n: number): boolean => Number.isInteger(n) && n >= 0 && n <= MAX_NUMBER;

/** The numbers of a marker's inside: "2, 4" is 2 and 4, "1-3" is 1, 2 and 3 (a range stops after 16). */
export function markerNumbers(inner: string): number[] {
  const out: number[] = [];
  for (const part of inner.split(',')) {
    const ends = part.split(/[–-]/).map((s) => Number(s.trim()));
    const from = ends[0] ?? NaN;
    const to = ends[ends.length - 1] ?? NaN;
    if (!isNumber(from) || !isNumber(to)) continue;
    const last = ends.length > 1 && to >= from ? Math.min(to, from + MAX_RANGE - 1) : from;
    for (let n = from; n <= last; n++) out.push(n);
  }
  return out;
}

/** The model sometimes cites a number it was not given: keep only [n] that exist in `sources`. */
export function keepKnownMarkers(text: string, sources: AnySource[]): string {
  const known = new Set(sources.map((s) => s.n));
  return text.replace(MARKER_GROUP, (all, space: string, inner: string) => {
    const kept = markerNumbers(inner).filter((n) => known.has(n));
    if (kept.length) return `${space}[${kept.join(', ')}]`;
    // a range with no real source is plain text ("[0-9]"): it stays; any other unknown marker goes
    return /[–-]/.test(inner) ? all : '';
  });
}

// A code span may run over lines inside one paragraph; a blank line ends it.
const CITE = /\x60(?:[^\x60\n]|\n(?!\s*\n))+\x60|\[(\d{1,3}(?:\s*[,–-]\s*\d{1,3})*)\]/g;

/** The source numbers the answer cites, read like the badges: [2], [2, 3] and [1-3], known numbers only. */
export function citedNumbers(answer: string, sources: AnySource[]): Set<number> {
  const known = new Set(sources.map((s) => s.n));
  const out = new Set<number>();
  for (const m of answer.matchAll(CITE)) {
    for (const n of markerNumbers(m[1] ?? '')) if (known.has(n)) out.add(n);
  }
  return out;
}

/**
 * The sources a finished turn lists. Research shows every web page and tool result but only the notes and docs the
 * answer cites (numbers stay as they are); Ask lists them all.
 */
export function listedSources(
  turn: Pick<AnsweredTurn, 'answer' | 'sources' | 'mode'>,
): AnySource[] {
  if (turn.mode !== 'research') return turn.sources;
  const cited = citedNumbers(turn.answer, turn.sources);
  return turn.sources.filter((s) => s.kind === 'web' || s.kind === 'tool' || cited.has(s.n));
}

/** A title safe inside a [[wikilink]]: brackets and line breaks would end it early. */
const linkTitle = (title: string): string =>
  title.replace(/[[\]]/g, '').replace(/\s+/g, ' ').trim();

/** Emphasis only where it opens at a word edge and closes at one: 2*3*4 and snake__case__name stay. */
const EMPHASIS = /(?<!\w)(\*\*|__|\*|_)(?=\S)(.+?)(?<=\S)\1(?!\w)/g;

const plain = (line: string): string =>
  stripMarkers(line)
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s*(?:#{1,6}|>|[-*+]|\d+[.)])\s+/, '')
    .replace(/`+/g, '')
    .replace(/~~(.+?)~~/g, '$1')
    .replace(EMPHASIS, '$2')
    .replace(EMPHASIS, '$2')
    .replace(/\s+/g, ' ')
    .trim();

/** The first line of an answer that says something, as plain text for the Recent list. */
export function firstAnswerLine(answer: string): string {
  for (const line of answer.split(/\r?\n/)) {
    const text = plain(line.slice(0, LINE_CAP));
    if (text) return text;
  }
  return '';
}

/** A title safe inside a markdown link's brackets. */
const flat = (s: string): string => s.replace(/\s+/g, ' ').trim();
const webTitle = (s: { title: string; host: string }): string =>
  flat(s.title.replace(/[[\]\\`]/g, '')) || s.host;

function sourceLines(sources: AnySource[], numbered: boolean, link: boolean): string[] {
  return sources.map((s) => {
    let title: string;
    if (s.kind === 'web') {
      // A web page is a markdown link in a saved note and its title plus host in plain text.
      title = link
        ? `[${webTitle(s)}](${s.url.replace(/\(/g, '%28').replace(/\)/g, '%29')}) (${s.host})`
        : `${flat(s.title) || s.host} (${s.host})`;
    } else if (s.kind === 'tool') {
      title = link ? '`' + s.server + '.' + s.tool + '`' : s.server + '.' + s.tool;
    } else {
      title = link ? `[[${linkTitle(s.title)}]]` : s.title;
    }
    return numbered ? `[${s.n}] ${title}` : title;
  });
}

/** What "Save" writes: the note title and body, following the switches of the save popover. */
export function turnToMarkdown(
  turn: AnsweredTurn,
  choice: Pick<SaveChoice, 'title' | 'answer' | 'markers' | 'sources'>,
): { title: string; body: string } {
  const parts: string[] = [];
  if (choice.answer) {
    parts.push(
      choice.markers
        ? keepKnownMarkers(turn.answer, turn.sources).trim()
        : stripMarkers(turn.answer).trim(),
    );
  }
  const listed = listedSources(turn);
  if (choice.sources && listed.length) {
    const lines = sourceLines(listed, choice.markers, true).map((l) => `- ${l}`);
    parts.push(['## Sources', ...lines].join('\n'));
  }
  return { title: choice.title ? turn.question.trim() : '', body: parts.join('\n\n') };
}

/** Copy: the answer as shown, then the numbered sources by title. */
export function turnToClipboard(turn: Pick<AnsweredTurn, 'answer' | 'sources' | 'mode'>): string {
  const answer = keepKnownMarkers(turn.answer, turn.sources).trim();
  const listed = listedSources(turn);
  if (!listed.length) return answer;
  return `${answer}\n\nSources\n${sourceLines(listed, true, false).join('\n')}`;
}
