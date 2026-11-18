import { useCallback, useEffect, useRef, useState } from 'react';
import {
  announceRevoked,
  getClient,
  listDevices,
  revokeDevice,
  subscribeDevices,
  type Device,
} from '@cache/core';
import { onAppState } from '../../native/appState';
import { keepLive } from '../../native/keepLive';
import { onConnectivity } from '../../native/network';
import { toast } from '../../ui/Toast';

/** The devices still signed in; follows another device signing in or out without a reload. */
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
  useEffect(() => onConnectivity((online) => online && void refresh()), [refresh]);

  // the feed is made again when the app returns, and the list is read afresh
  useEffect(() => keepLive(() => subscribeDevices(() => void refresh())), [refresh]);
  useEffect(() => onAppState((active) => active && void refresh()), [refresh]);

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

  return { devices, signOut };
}
