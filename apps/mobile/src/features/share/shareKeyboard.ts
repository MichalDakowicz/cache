import { DeviceEventEmitter, Keyboard } from 'react-native';
import { shareIn } from '../../../modules/share-in';

type Metrics = ReturnType<typeof Keyboard.metrics>;

/** Makes the app believe the keyboard is as `to` says: up there, or gone. */
function say(to: Metrics): void {
  const endCoordinates = to ?? Keyboard.metrics();
  if (!endCoordinates) return;
  const event = { duration: 0, easing: 'keyboard', endCoordinates };
  DeviceEventEmitter.emit(to ? 'keyboardDidShow' : 'keyboardDidHide', event);
}

/** Share windows mounted: an old one can be destroyed after the next is up. */
let windows = 0;
/** The keyboard as Cache's own window last reported it. */
let behind: Metrics;

/**
 * The app has one idea of the keyboard, but each window reports only its own changes, and never that
 * it left with the keyboard up: Cache's dock would stay away. So the share window puts back what
 * Cache's window believes as it leaves, and its own as it returns. Said again once the window is
 * gone: it can still report the keyboard while it closes. Returns what to run as it unmounts.
 */
export function watchShareKeyboard(): () => void {
  if (!windows) behind = Keyboard.metrics();
  windows += 1;
  let away = false;
  let own: Metrics;
  const sub = shareIn.addListener('onFront', ({ front }) => {
    if (front !== away) return;
    away = !front;
    const now = Keyboard.metrics();
    if (away) own = now;
    else behind = now;
    say(away ? behind : own);
  });
  return () => {
    sub.remove();
    windows -= 1;
    if (!windows) say(behind);
  };
}
