import { routeHash } from '../../lib/route';

/** `#/ask` is the empty Ask; the rest of the address says which page. Ids are not secret. */
export const askHash = {
  empty: (): string => routeHash('ask'),
  chat: (id: string): string => routeHash('ask', [encodeURIComponent(id)]),
  find: (): string => routeHash('ask', ['find']),
  kept: (id: string): string => routeHash('ask', ['kept', encodeURIComponent(id)]),
};

export type AskPage =
  | { page: 'empty' }
  | { page: 'find' }
  | { page: 'kept'; id: string }
  | { page: 'chat'; id: string };

const decode = (raw: string): string => {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
};

export function askPage(rest: string[]): AskPage {
  const [first, second] = rest;
  if (!first) return { page: 'empty' };
  if (first === 'find' && rest.length === 1) return { page: 'find' };
  if (first === 'kept') return second ? { page: 'kept', id: decode(second) } : { page: 'empty' };
  return { page: 'chat', id: decode(first) };
}
