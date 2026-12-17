import { useEffect, useState } from 'react';
import { AppState, TurboModuleRegistry, type AppStateStatus, type TurboModule } from 'react-native';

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

interface NativeAppState extends TurboModule {
  getCurrentAppState(ok: (state: { app_state: string }) => void, fail: (e: unknown) => void): void;
}
const nativeAppState = TurboModuleRegistry.get<NativeAppState>('AppState');

/**
 * Android drops its "active" report while the JS side is being reattached (Back out of Cache, then
 * the launcher), so a cover that only waits for it can stay up over a working app. So on mount
 * Android's own state is asked for, and the window coming to the front counts as being in front.
 */
export function useForeground(): boolean {
  const [active, setActive] = useState(notAway);
  useEffect(() => {
    const off = onAppState(setActive);
    const focus = AppState.addEventListener('focus', () => setActive(true));
    nativeAppState?.getCurrentAppState(
      (state) => setActive(state.app_state === 'active'),
      () => {},
    );
    return () => {
      off();
      focus.remove();
    };
  }, []);
  return active;
}
