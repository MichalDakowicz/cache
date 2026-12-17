export { searchAll } from './api';
export { matchesQuery, searchRows } from './local';
export type { SearchRow } from './rank';
export { searchTerms, toTsQuery } from './query';
export { snippetSegments, plainSnippet } from './snippet';
export type { SnippetSegment } from './snippet';
export type {
  SearchResult,
  SearchKind,
  SearchOptions,
  LocalSearchHit,
  LocalSearchSource,
} from './types';
export { hasHit, highlight, noteResultHint, resultHint, resultLabel, shortAge } from './display';
export type { Segment } from './display';
export {
  NONE as NO_FOUND,
  SERVER_SLOW_MS,
  searchWithFallback,
  serverTrouble,
} from './withFallback';
export type { Found as SearchFound, LocalAnswer } from './withFallback';
