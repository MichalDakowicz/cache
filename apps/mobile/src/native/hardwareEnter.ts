import { DeviceEventEmitter } from 'react-native';
import { createKeyUps } from '../lib/enterOnce';

const ups = createKeyUps();

// React Native reports a hardware Enter (and Space, D-pad centre) as `select`; action 1 is key up
DeviceEventEmitter.addListener(
  'onHWKeyEvent',
  (e: { eventType?: string; eventKeyAction?: number }) => {
    if (e.eventType === 'select' && e.eventKeyAction === 1) ups.up(Date.now());
  },
);

/**
 * An Enter that reached an input after its own Enter had moved the caret on: `go` puts it where
 * the caret is now, unless it was the key-up half of a hardware Enter. The short wait lets that
 * key-up's report arrive first.
 */
export function enterAgain(go: () => void) {
  setTimeout(() => {
    if (!ups.claim(Date.now())) go();
  }, 50);
}
