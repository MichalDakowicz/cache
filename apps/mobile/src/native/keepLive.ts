import { keepSubscribed } from '../lib/keepSubscribed';
import { onAppState } from './appState';
import { onConnectivity } from './network';

/**
 * A realtime subscription kept alive on a phone: made again when the app comes back to the front
 * and when the network returns, since a socket the system put to sleep may never report it is gone.
 */
export const keepLive = (subscribe: () => () => void | Promise<void>): (() => void) =>
  keepSubscribed(subscribe, [
    (fire) => onAppState((active) => active && fire()),
    (fire) => onConnectivity((online) => online && fire()),
  ]);
