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

/** For covers: only a clear "not in front" counts, so an unknown start state never hides the app. */
const notAway = (): boolean =>
  AppState.currentState !== 'background' && AppState.currentState !== 'inactive';

export function useForeground(): boolean {
  const [active, setActive] = useState(notAway);
  useEffect(() => onAppState(setActive), []);
  return active;
}
