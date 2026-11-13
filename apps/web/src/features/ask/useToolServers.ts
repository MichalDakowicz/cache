import { useEffect, useSyncExternalStore } from 'react';
import type { McpServer } from '@cache/core';
import { useSecretsSession } from '../lock/secretsSession';
import {
  knownServers,
  loadServers,
  probeDue,
  reachability,
  storeVersion,
  subscribeServers,
} from './toolServers';

const NONE: McpServer[] = [];

/** The saved MCP servers (empty until read). */
export function useToolServers(): McpServer[] {
  useEffect(() => {
    void loadServers();
  }, []);
  useSyncExternalStore(subscribeServers, storeVersion);
  return knownServers() ?? NONE;
}

/** Whether a server answered when last probed; undefined when not probed or skipped. */
export function useReach(): (id: string) => boolean | undefined {
  useSyncExternalStore(subscribeServers, storeVersion);
  const map = reachability();
  return (id) => map.get(id);
}

/**
 * The servers plus whether each answered when this mounted. `reachable` is undefined while a
 * server has not been probed or was skipped (secrets locked): neither Connected nor Not reachable.
 */
export function useToolStatus(): {
  servers: McpServer[];
  reachable: (id: string) => boolean | undefined;
} {
  const servers = useToolServers();
  const session = useSecretsSession();
  const ids = servers.map((s) => s.id).join(',');
  const open = session !== null;
  useEffect(() => {
    if (servers.length) void probeDue(servers, session);
    // probe again when the list's ids change or secrets open/close, not on every tool-list refresh
  }, [ids, open]);
  return { servers, reachable: useReach() };
}
