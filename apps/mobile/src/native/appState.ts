import { useEffect, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

/** Calls `listener` whenever the app goes between foreground and background; returns the unsubscribe. */
export function onAppState(listener: (active: boolean) => void): () => void {
  const subscription = AppState.addEventListener('change', (state: AppStateStatus) =>
    listener(state === 'active'),
  );
  return () => subscription.remove();
}

export const isForeground = (): boolean => AppState.currentState === 'active';

export function useForeground(): boolean {
  const [active, setActive] = useState(isForeground);
  useEffect(() => onAppState(setActive), []);
  return active;
}
