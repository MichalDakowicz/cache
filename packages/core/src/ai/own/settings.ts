const KEY = 'cache-ai-own';

export const DEFAULT_OWN_URL = 'http://localhost:11434';

export interface OwnOllama {
  on: boolean;
  url: string;
  chatModel: string | null;
  /** The server's search model as last seen online: the model the local vectors must be made by. */
  searchModel: string | null;
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * The address as `http(s)://host[:port]`, or null when it is not this computer: on the web only
 * localhost, 127.0.0.1 and [::1] are accepted, so no note text ever goes to another machine.
 */
export function validOwnUrl(input: string): string | null {
  const text = input.trim();
  if (!text) return null;
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(text) ? text : `http://${text}`);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (!LOCAL_HOSTS.has(url.hostname)) return null;
  if (url.username || url.password || url.search || url.hash) return null;
  if (url.pathname !== '/') return null;
  return url.origin;
}

const listeners = new Set<() => void>();
const dropped = new Set<() => void>();

/** Runs after the setting is turned off (the vectors must go at once). Returns what removes it. */
export function onOwnTurnedOff(fn: () => void): () => void {
  dropped.add(fn);
  return () => {
    dropped.delete(fn);
  };
}

/** Hears every change of the setting, in this tab or another one. Returns what removes it. */
export function subscribeOwn(fn: () => void): () => void {
  listeners.add(fn);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) fn();
  };
  globalThis.addEventListener?.('storage', onStorage);
  return () => {
    listeners.delete(fn);
    globalThis.removeEventListener?.('storage', onStorage);
  };
}

function stored(): Partial<OwnOllama> {
  try {
    const raw = JSON.parse(globalThis.localStorage.getItem(KEY) ?? 'null') as unknown;
    return raw && typeof raw === 'object' ? (raw as Partial<OwnOllama>) : {};
  } catch {
    return {};
  }
}

const text = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

/** Off by default; this device only, never sent to the server. */
export function readOwnOllama(): OwnOllama {
  const raw = stored();
  return {
    on: raw.on === true,
    url: (typeof raw.url === 'string' && validOwnUrl(raw.url)) || DEFAULT_OWN_URL,
    chatModel: text(raw.chatModel),
    searchModel: text(raw.searchModel),
  };
}

export function writeOwnOllama(patch: Partial<OwnOllama>): OwnOllama {
  const before = readOwnOllama();
  const url = patch.url === undefined ? before.url : (validOwnUrl(patch.url) ?? before.url);
  const next: OwnOllama = { ...before, ...patch, url };
  try {
    globalThis.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // storage blocked: the setting simply does not stick
  }
  listeners.forEach((fn) => fn());
  if (before.on && !next.on) dropped.forEach((fn) => fn());
  return next;
}

/** Part of leaving a device. */
export function clearOwnOllama(): void {
  try {
    globalThis.localStorage.removeItem(KEY);
  } catch {
    // storage blocked: nothing was written either
  }
  listeners.forEach((fn) => fn());
}

/** Remembers the server's search model for the times it cannot be asked. */
export function rememberSearchModel(model: string): void {
  if (model && readOwnOllama().searchModel !== model) writeOwnOllama({ searchModel: model });
}
