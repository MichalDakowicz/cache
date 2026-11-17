import { useEffect, useState } from 'react';
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';

let online = true;
const listeners = new Set<(online: boolean) => void>();

const reachable = (state: NetInfoState): boolean =>
  state.isConnected !== false && state.isInternetReachable !== false;

NetInfo.addEventListener((state) => {
  const next = reachable(state);
  if (next === online) return;
  online = next;
  listeners.forEach((l) => l(next));
});

/** What the phone itself says; only a clear "offline" counts, a server that does not answer is not that. */
export const isOnline = (): boolean => online;

export function onConnectivity(listener: (online: boolean) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useOnline(): boolean {
  const [value, setValue] = useState(online);
  useEffect(() => {
    setValue(online);
    return onConnectivity(setValue);
  }, []);
  return value;
}
