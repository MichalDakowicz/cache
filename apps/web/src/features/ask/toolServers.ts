import {
  listServers,
  probeServer,
  setOnDefault,
  type McpServer,
  type SecretSession,
} from '@cache/core';

let servers: McpServer[] | null = null;
let loading: Promise<McpServer[]> | null = null;
/** Last probe result per server id; a server never probed (or skipped while locked) has none. */
let reach = new Map<string, boolean>();
/** When each server was last probed; the popover and Settings probe a server once a minute. */
const probedAt = new Map<string, number>();
const PROBE_EVERY_MS = 60_000;
const listeners = new Set<() => void>();
let version = 0;

const notify = (): void => {
  version += 1;
  listeners.forEach((l) => l());
};

export const knownServers = (): McpServer[] | null => servers;
export const reachability = (): Map<string, boolean> => reach;
export const storeVersion = (): number => version;

export function subscribeServers(l: () => void): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** The saved servers, read once; an offline server leaves the list empty and is tried again. */
export function loadServers(): Promise<McpServer[]> {
  if (servers) return Promise.resolve(servers);
  loading ??= listServers()
    .then((read) => {
      servers = read;
      notify();
      return read;
    })
    .catch(() => [] as McpServer[])
    .finally(() => {
      loading = null;
    });
  return loading;
}

/** Replaces the list after an add, remove or change; `reach` forgets servers that are gone. */
export function setServers(next: McpServer[]): void {
  servers = next;
  reach = new Map([...reach].filter(([id]) => next.some((s) => s.id === id)));
  notify();
}

export function patchServer(id: string, change: Partial<McpServer>): void {
  if (servers) setServers(servers.map((s) => (s.id === id ? { ...s, ...change } : s)));
}

/** Probes one server and keeps what it learned (status, fresh tool list). No session: tokens skip. */
export async function probeOne(server: McpServer, session: SecretSession | null): Promise<void> {
  if (server.hasToken && (!session || session.locked)) {
    reach.delete(server.id);
    return notify();
  }
  probedAt.set(server.id, Date.now());
  const found = await probeServer(server, session);
  reach = new Map(reach).set(server.id, found.ok);
  if (found.ok && found.tools) patchServer(server.id, { tools: found.tools });
  else notify();
}

/** Probes the servers not probed in the last minute; the rest keep the status they have. */
export const probeDue = (list: McpServer[], session: SecretSession | null): Promise<void[]> => {
  const now = Date.now();
  const due = list.filter((s) => now - (probedAt.get(s.id) ?? -Infinity) >= PROBE_EVERY_MS);
  return Promise.all(due.map((s) => probeOne(s, session)));
};

/** Forgets when servers were probed (tests). */
export const resetProbes = (): void => probedAt.clear();

/** Make default: the chat's servers become the ones "On for new chats", the others turn off. */
export async function saveToolDefaults(ids: string[]): Promise<void> {
  const list = servers ?? (await listServers());
  const on = new Set(ids);
  const changed = list.filter((s) => s.onDefault !== on.has(s.id));
  await Promise.all(changed.map((s) => setOnDefault(s.id, on.has(s.id))));
  setServers(list.map((s) => ({ ...s, onDefault: on.has(s.id) })));
}
