import { useEffect, useState } from 'react';
import { oneTimeView, untilNextSecond, type OtpView } from './otpView';

export interface LiveCode {
  view: OtpView | null;
  /** The countdown just wrapped round: the ring refills without sweeping back. */
  wrapped: boolean;
}

/**
 * The code for a key, ticking on the second while the page is visible: one timer, paused when
 * the tab is hidden and brought up to date the moment it shows again. Nothing is kept anywhere
 * else; the key and the code live in this component's state.
 */
export function useOneTimeCode(totp: string): LiveCode {
  const [live, setLive] = useState<LiveCode>({ view: null, wrapped: false });

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const tick = async () => {
      const next = await oneTimeView(totp);
      if (stopped) return;
      setLive((now) => ({
        view: next,
        wrapped: !!next && !!now.view && next.left > now.view.left,
      }));
      timer = setTimeout(() => void tick(), untilNextSecond());
    };
    const onVisibility = () => {
      clearTimeout(timer);
      if (!document.hidden) void tick();
    };

    setLive({ view: null, wrapped: false });
    if (!document.hidden) void tick();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [totp]);

  return live;
}
