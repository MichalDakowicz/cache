export const SECTIONS = ['notes', 'vault', 'envs', 'ask', 'settings'] as const;
export type Section = (typeof SECTIONS)[number];
export const DEFAULT_SECTION: Section = 'notes';

export interface Route {
  section: Section;
  /** Path after the section, e.g. `#/notes/abc` gives `['abc']`. */
  rest: string[];
}

/** A note (sheet) or doc open in the notes section: `#/notes/n/<id>`, `#/notes/d/<id>`. */
export interface OpenTarget {
  kind: 'note' | 'doc';
  id: string;
}

const KIND_SEGMENT = { note: 'n', doc: 'd' } as const;

export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#\/?/, '').split('?')[0] ?? '';
  const [name = '', ...rest] = path.split('/').filter(Boolean);
  const section = SECTIONS.find((s) => s === name);
  return section ? { section, rest } : { section: DEFAULT_SECTION, rest: [] };
}

export function routeHash(section: Section, rest: string[] = []): string {
  return `#/${[section, ...rest].join('/')}`;
}

export const LIST_HASH = routeHash('notes');

export function openHash(kind: OpenTarget['kind'], id: string): string {
  return routeHash('notes', [KIND_SEGMENT[kind], encodeURIComponent(id)]);
}

export function openTarget(route: Route): OpenTarget | null {
  const [segment, raw, ...extra] = route.rest;
  if (route.section !== 'notes' || !raw || extra.length) return null;
  const kind = segment === 'n' ? 'note' : segment === 'd' ? 'doc' : null;
  if (!kind) return null;
  try {
    return { kind, id: decodeURIComponent(raw) };
  } catch {
    return null;
  }
}

/** The login selected in the vault: `#/vault/<id>`. Ids are not secret. */
export function vaultHash(id?: string): string {
  return routeHash('vault', id ? [encodeURIComponent(id)] : []);
}

/**
 * The id in `#/vault/<id>`; null when the address has none. An id that cannot be decoded is
 * returned as written: it matches no login, so nothing is selected rather than the first one.
 */
export function vaultTarget(route: Route): string | null {
  const [raw, ...extra] = route.rest;
  if (route.section !== 'vault' || !raw || extra.length) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/** The env file open in the envs section: `#/envs/<fileId>`. Ids are not secret. */
export function envsHash(id?: string): string {
  return routeHash('envs', id ? [encodeURIComponent(id)] : []);
}

/** The id in `#/envs/<id>`; like the vault's, an undecodable one is returned as written. */
export function envsTarget(route: Route): string | null {
  const [raw, ...extra] = route.rest;
  if (route.section !== 'envs' || !raw || extra.length) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}
