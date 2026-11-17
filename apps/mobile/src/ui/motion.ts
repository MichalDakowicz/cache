import { useEffect, useState } from 'react';
import { AccessibilityInfo, Easing } from 'react-native';
import { native } from '@cache/tokens/native';

const [x1, y1, x2, y2] = native.motion.ease;
const [ox1, oy1, ox2, oy2] = native.motion.easeOut;

/** Things show on the house curve and hide faster on its exit curve. */
export const easeIn = Easing.bezier(x1, y1, x2, y2);
export const easeOut = Easing.bezier(ox1, oy1, ox2, oy2);
export const SHOW_MS = native.motion.in;
export const HIDE_MS = native.motion.out;

/** True while the system asks for less motion: durations go to zero, nothing else changes. */
export function useCalm(): boolean {
  const [calm, setCalm] = useState(false);
  useEffect(() => {
    let live = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((on) => live && setCalm(on));
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setCalm);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return calm;
}
