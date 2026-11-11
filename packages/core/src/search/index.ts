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
