import { NO_FILTER, type NoteFilter } from '@cache/core';

/** The selected tag goes when its chip has left the row (moved away, or the workspace changed). */
export const keepTag = (filter: NoteFilter, tags: string[]): NoteFilter =>
  filter.tag !== null && !tags.includes(filter.tag) ? NO_FILTER : filter;
