import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from '../../lib/toast';
import { useSyncStatus } from '../sync/useSyncStatus';
import {
  announceRevoked,
  getClient,
  listDevices,
  renameDevice,
  revokeDevice,
  subscribeDevices,
  type Device,
} from '@cache/core';

export function useDevices() {
  const [devices, setDevices] = useState<Device[] | null>(null);
  const ticket = useRef(0);

  const refresh = useCallback(async () => {
    const mine = ++ticket.current;
    try {
      const list = await listDevices(getClient());
      if (mine === ticket.current) setDevices(list);
    } catch {
      // the last good list stays; only a list never loaded settles on empty
      setDevices((current) => current ?? []);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // a list that failed while offline fills in when the connection is back
  const offline = useSyncStatus().status.offline;
  const wasOffline = useRef(offline);
  useEffect(() => {
    if (wasOffline.current && !offline) void refresh();
    wasOffline.current = offline;
  }, [offline, refresh]);
  useEffect(() => {
    const back = () => void refresh();
    window.addEventListener('online', back);
    return () => window.removeEventListener('online', back);
  }, [refresh]);

  // another device signed in, was renamed or signed out: the list follows without a reload
  useEffect(() => {
    try {
      return subscribeDevices(() => void refresh());
    } catch {
      return undefined;
    }
  }, [refresh]);

  const signOut = useCallback(
    async (id: string) => {
      setDevices((current) => current?.filter((d) => d.id !== id) ?? null);
      try {
        await revokeDevice(getClient(), id);
        // the signed-out device cannot see its own row change; this tells it now
        await announceRevoked(getClient(), id).catch(() => undefined);
      } catch {
        toast('Could not reach the server');
      } finally {
        await refresh();
      }
    },
    [refresh],
  );

  const rename = useCallback(
    async (id: string, name: string) => {
      setDevices((current) => current?.map((d) => (d.id === id ? { ...d, name } : d)) ?? null);
      try {
        await renameDevice(getClient(), id, name);
      } catch {
        toast('Could not reach the server');
        await refresh();
      }
    },
    [refresh],
  );

  return { devices, signOut, rename };
}
