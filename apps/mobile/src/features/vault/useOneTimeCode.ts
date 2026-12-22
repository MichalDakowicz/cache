import { useEffect, useState } from 'react';
import { useForeground } from '../../native/appState';
import { oneTimeView, untilNextSecond, type OtpView } from '@cache/core';

/** The code for a key, ticking on the second while Cache is in front. */
export function useOneTimeCode(totp: string): OtpView | null {
  const [view, setView] = useState<OtpView | null>(null);
  const foreground = useForeground();
  useEffect(() => {
    if (!foreground) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      const next = await oneTimeView(totp);
      if (stopped) return;
      setView(next);
      timer = setTimeout(() => void tick(), untilNextSecond());
    };
    void tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [totp, foreground]);
  return view;
}
