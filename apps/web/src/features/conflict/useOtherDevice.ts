import { useEffect, useState } from 'react';
import { getClient, listDevices } from '@cache/core';

/** The name Settings → Devices gives the device that wrote the other version; null when unknown. */
export function useOtherDevice(deviceId: string | null): string | null {
  const [found, setFound] = useState<{ id: string; name: string } | null>(null);
  useEffect(() => {
    if (!deviceId) return;
    let live = true;
    listDevices(getClient()).then(
      (list) => {
        const name = list.find((d) => d.id === deviceId)?.name;
        if (live && name) setFound({ id: deviceId, name });
      },
      // offline or refused: the sheet says "the other device"
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [deviceId]);
  return found && found.id === deviceId ? found.name : null;
}
