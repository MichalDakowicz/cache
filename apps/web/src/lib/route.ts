export const SECTIONS = ['notes', 'vault', 'envs', 'ask', 'settings'] as const;
export type Section = (typeof SECTIONS)[number];
export const DEFAULT_SECTION: Section = 'notes';

export interface Route {
  section: Section;
  /** Path after the section, e.g. `#/notes/abc` gives `['abc']`. */
  rest: string[];
}

export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#\/?/, '').split('?')[0] ?? '';
  const [name = '', ...rest] = path.split('/').filter(Boolean);
  const section = SECTIONS.find((s) => s === name);
  return section ? { section, rest } : { section: DEFAULT_SECTION, rest: [] };
}

export function routeHash(section: Section, rest: string[] = []): string {
  return `#/${[section, ...rest].join('/')}`;
}
