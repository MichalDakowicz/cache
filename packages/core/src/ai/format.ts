import type { SaveChoice, Source } from './types';

interface AnsweredTurn {
  question: string;
  answer: string;
  sources: Source[];
}

/** [1], [1][2], [1, 2] and [1-3], with the space before them; markdown links like [1](url) stay. */
const MARKERS = /(?:[ \t]*\[\d+(?:\s*[,–-]\s*\d+)*\](?!\())+/g;

export const stripMarkers = (text: string): string => text.replace(MARKERS, '');

/** A title safe inside a [[wikilink]]: brackets and line breaks would end it early. */
const linkTitle = (title: string): string =>
  title.replace(/[[\]]/g, '').replace(/\s+/g, ' ').trim();

/** Emphasis only where it opens at a word edge and closes at one: 2*3*4 and mcp__Claude_Browser__ stay. */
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
    const text = plain(line);
    if (text) return text;
  }
  return '';
}

function sourceLines(sources: Source[], numbered: boolean, link: boolean): string[] {
  return sources.map((s) => {
    const title = link ? `[[${linkTitle(s.title)}]]` : s.title;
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
    parts.push(choice.markers ? turn.answer.trim() : stripMarkers(turn.answer).trim());
  }
  if (choice.sources && turn.sources.length) {
    const lines = sourceLines(turn.sources, choice.markers, true).map((l) => `- ${l}`);
    parts.push(['## Sources', ...lines].join('\n'));
  }
  return { title: choice.title ? turn.question.trim() : '', body: parts.join('\n\n') };
}

/** Copy: the answer as shown, then the numbered sources by title. */
export function turnToClipboard(turn: Pick<AnsweredTurn, 'answer' | 'sources'>): string {
  const answer = turn.answer.trim();
  if (!turn.sources.length) return answer;
  return `${answer}\n\nSources\n${sourceLines(turn.sources, true, false).join('\n')}`;
}
