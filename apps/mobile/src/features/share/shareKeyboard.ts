import { DeviceEventEmitter, Keyboard } from 'react-native';
import { shareIn } from '../../../modules/share-in';

/** Says the keyboard went; returns what takes that back. */
function sayGone(): (() => void) | undefined {
  const at = Keyboard.metrics();
  if (!at) return undefined;
  const event = { duration: 0, easing: 'keyboard', endCoordinates: at };
  DeviceEventEmitter.emit('keyboardDidHide', event);
  return () => DeviceEventEmitter.emit('keyboardDidShow', event);
}

/** Share windows mounted: an old one can be destroyed after the next is up. */
let windows = 0;

/**
 * React Native never reports the keyboard gone when its window leaves with it up, and the app behind
 * would keep its dock away: the share window says it itself, and takes it back if it returns (no
 * second report comes then either). Said again once the window is gone: it can still report the
 * keyboard while it closes. Runs while the window is mounted; returns what to run as it goes.
 */
export function watchShareKeyboard(): () => void {
  windows += 1;
  let back: (() => void) | undefined;
  const sub = shareIn.addListener('onFront', ({ front }) => {
    if (!front) return void (back = sayGone() ?? back);
    back?.();
    back = undefined;
  });
  return () => {
    sub.remove();
    windows -= 1;
    if (!windows) sayGone();
  };
}
