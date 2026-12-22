import { useEffect, useState } from 'react';
import { subscribeSecrets } from '@cache/core';
import { onAppState } from '../../native/appState';
import { keepLive } from '../../native/keepLive';
import { onConnectivity } from '../../native/network';
import { toast } from '../../ui/Toast';
import { secretsSession } from './session';

const DELAY = 250;

/**
 * What `read` makes of the open secrets, read again when another device changes them. Null until
 * the first answer, so "Nothing here." never flashes. `read` must be stable.
 */
export function useSecretRead<T>(read: () => Promise<T>): T | null {
  const [data, setData] = useState<T | null>(null);
  useEffect(() => {
    let latest = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = async (quiet: boolean) => {
      const ticket = ++latest;
      try {
        const next = await read();
        if (ticket === latest) setData(next);
      } catch {
        // a lock in the meantime is not a network problem; a later read keeps what is shown
        if (!quiet && ticket === latest && secretsSession()) toast('Could not reach the server');
      }
    };
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void run(true), DELAY);
    };
    void run(false);
    const stops = [
      keepLive(() => subscribeSecrets(soon)),
      onAppState((active) => active && soon()),
      onConnectivity((online) => online && soon()),
    ];
    return () => {
      latest += 1;
      clearTimeout(timer);
      stops.forEach((stop) => stop());
    };
  }, [read]);
  return data;
}
