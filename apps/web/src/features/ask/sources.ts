import type { Source, Turn } from '@cache/core';

export type AnySource = Turn['sources'][number];
export type WebSource = Extract<AnySource, { kind: 'web' }>;
export type ToolSource = Extract<AnySource, { kind: 'tool' }>;
/** What a research turn keeps to redraw its steps; never page text. */
export type ResearchFacts = NonNullable<Turn['research']>;

export const isWeb = (s: AnySource): s is WebSource => s.kind === 'web';
export const isTool = (s: AnySource): s is ToolSource => s.kind === 'tool';
export const noteSources = (list: readonly AnySource[]): Source[] =>
  list.filter((s): s is Source => s.kind === 'note' || s.kind === 'doc');
export const webSources = (list: readonly AnySource[]): WebSource[] => list.filter(isWeb);
export const toolSources = (list: readonly AnySource[]): ToolSource[] => list.filter(isTool);

/** A page address that is safe to put in a link; anything else is not a link at all. */
export const webUrl = (s: WebSource): string | null => (/^https?:\/\//i.test(s.url) ? s.url : null);

/** Opens a web source in a new tab, without handing it this page. */
export function openWeb(s: WebSource): void {
  const url = webUrl(s);
  if (url) window.open(url, '_blank', 'noopener,noreferrer');
}

/** How the sources list after an answer: grouped only when web pages or tool results are among them. */
export function groupSources(list: readonly AnySource[]): {
  notes: Source[];
  web: WebSource[];
  tools: ToolSource[];
  grouped: boolean;
} {
  const notes = noteSources(list);
  const web = webSources(list);
  const tools = toolSources(list);
  return { notes, web, tools, grouped: web.length > 0 || tools.length > 0 };
}
