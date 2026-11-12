import { listedSources, type Source, type Turn } from '@cache/core';

export type AnySource = Turn['sources'][number];
export type WebSource = Extract<AnySource, { kind: 'web' }>;
/** What a research turn keeps to redraw its steps; never page text. */
export type ResearchFacts = NonNullable<Turn['research']>;

export const isWeb = (s: AnySource): s is WebSource => s.kind === 'web';
export const noteSources = (list: readonly AnySource[]): Source[] =>
  list.filter((s): s is Source => s.kind !== 'web');
export const webSources = (list: readonly AnySource[]): WebSource[] => list.filter(isWeb);

/** A page address that is safe to put in a link; anything else is not a link at all. */
export const webUrl = (s: WebSource): string | null => (/^https?:\/\//i.test(s.url) ? s.url : null);

/** Opens a web source in a new tab, without handing it this page. */
export function openWeb(s: WebSource): void {
  const url = webUrl(s);
  if (url) window.open(url, '_blank', 'noopener,noreferrer');
}

/** How the sources list after an answer: grouped only when web pages are among them. */
export function groupSources(list: readonly AnySource[]): {
  notes: Source[];
  web: WebSource[];
  grouped: boolean;
} {
  const notes = noteSources(list);
  const web = webSources(list);
  return { notes, web, grouped: web.length > 0 };
}

/** The sources an answer lists below it: research keeps only the cited notes (all web pages stay). */
export const sourcesToList = (view: {
  mode: 'ask' | 'research';
  answer: string;
  sources: AnySource[];
}): AnySource[] => listedSources(view);
