import { useSyncExternalStore } from 'react';
import { createTouchHeld } from '../../lib/touchHeld';
import { onAppState } from '../../native/appState';

/** The fingers on the open note's screen: text is not swapped under one. */
export const screenTouch = createTouchHeld();

// an app sent away mid-touch never sees the release
onAppState((active) => active || screenTouch.clear());

export const useTouchHeld = (): boolean =>
  useSyncExternalStore(screenTouch.subscribe, screenTouch.held);
