import { refreshSecretsCopy, subscribeSecrets } from '@cache/core';
import { onAppState } from '../../native/appState';
import { keepLive } from '../../native/keepLive';
import { onConnectivity } from '../../native/network';

const SOON_MS = 1000;

/**
 * Keeps this phone's copy of the vault and envs current, as the ciphertext the server holds, so
 * they read offline. Needs no unlock; one read at a time, and one more when something moved
 * meanwhile.
 */
export function startSecretsMirror(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running = false;
  let again = false;
  const run = async (): Promise<void> => {
    if (running) {
      again = true;
      return;
    }
    running = true;
    do {
      again = false;
      await refreshSecretsCopy();
    } while (again);
    running = false;
  };
  const soon = () => {
    clearTimeout(timer);
    timer = setTimeout(() => void run(), SOON_MS);
  };
  void run();
  const stops = [
    onAppState((active) => active && soon()),
    onConnectivity((online) => online && soon()),
    keepLive(() => subscribeSecrets(soon)),
  ];
  return () => {
    clearTimeout(timer);
    stops.forEach((stop) => stop());
  };
}
