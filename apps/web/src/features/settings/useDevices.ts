import { useCallback, useEffect, useState } from 'react';
import { getClient, listDevices, revokeDevice, type Device } from '@cache/core';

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
        await revokeDevice(getClient(), id, Date.now());
      } finally {
        await refresh();
      }
    },
    [refresh],
  );

  return { devices, signOut };
}
