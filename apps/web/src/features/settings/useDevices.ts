import { useCallback, useEffect, useState } from 'react';
import { toast } from '../../lib/toast';
import { getClient, listDevices, renameDevice, revokeDevice, type Device } from '@cache/core';

export function useDevices() {
  const [devices, setDevices] = useState<Device[] | null>(null);

  const refresh = useCallback(async () => {
    try {
      setDevices(await listDevices(getClient()));
    } catch {
      setDevices((current) => current ?? []);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const signOut = useCallback(
    async (id: string) => {
      setDevices((current) => current?.filter((d) => d.id !== id) ?? null);
      try {
        await revokeDevice(getClient(), id);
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
