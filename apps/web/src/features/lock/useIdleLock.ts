import { useEffect } from 'react';
import { lastActivity, lastCheck, recordActivity, recordCheck } from './activity';
import { currentPolicy } from './deviceStore';
import { IDLE_CHECK_MS, shouldLock, sleptPast } from './idleRules';
import { followOtherTabs, lockApp } from './lockApp';
import { lockState } from './lockStore';
import { markTabAlive } from './tabAlive';

const SEEN_CHECK_MS = 1_000;
const SIGNS = ['keydown', 'pointerdown', 'pointermove', 'wheel', 'touchstart'] as const;

/**
 * Locks every tab once nobody has touched any Cache tab of this browser for the chosen time.
 * Timers sleep with the machine, so waking, focusing and showing a tab check the shared time too.
 */
export function useIdleLock(): void {
  useEffect(() => {
    let lastSeenCheck = 0;
    const check = () => {
      const now = Date.now();
      // read before this check writes its own time, so a tab's wake-up sees the others' checks
      const activity = lastActivity(localStorage);
      const checked = lastCheck(localStorage);
      recordCheck(localStorage, now);
      if (lockState().phase !== 'open') return;
      const minutes = currentPolicy().lockAfterMinutes;
      const idle = shouldLock(now, activity ?? now, minutes);
      if (idle || sleptPast(now, checked, activity, minutes)) lockApp(minutes);
    };
    // judged against the stored times first: a reload, a new tab or the first move after waking
    // from sleep must lock before this very activity counts as the user being here
    const seen = () => {
      const now = Date.now();
      if (now < lastSeenCheck || now - lastSeenCheck >= SEEN_CHECK_MS) {
        lastSeenCheck = now;
        check();
      }
      recordActivity(localStorage, now);
    };
    // a reload or restored tab was away while open; a fresh open starts the clock now
    if (markTabAlive(sessionStorage)) check();
    else {
      recordActivity(localStorage, Date.now(), true);
      recordCheck(localStorage, Date.now());
    }
    recordActivity(localStorage, Date.now(), true);
    const onVisible = () => document.visibilityState === 'visible' && check();
    SIGNS.forEach((sign) => window.addEventListener(sign, seen, { capture: true, passive: true }));
    const timer = setInterval(check, IDLE_CHECK_MS);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', check);
    const stopFollowing = followOtherTabs();
    return () => {
      SIGNS.forEach((sign) => window.removeEventListener(sign, seen, { capture: true }));
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', check);
      stopFollowing();
    };
  }, []);
}
