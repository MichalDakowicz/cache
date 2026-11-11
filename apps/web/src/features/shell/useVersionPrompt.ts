import { useCallback, useEffect, useRef } from 'react';
import { hasOpenWork, onOpenWorkReleased } from '../../lib/openWork';
import { toast, toastShowing, useToast } from '../../lib/toast';
import { fetchLatestBuild, shouldOffer } from '../../lib/versionOffer';
import { getSyncEngine } from '../sync/syncInstance';

const CHECK_EVERY_MS = 60 * 60 * 1000;
const SHOWN_SECONDS = 12;

const unsynced = (): Promise<number> =>
  getSyncEngine().then(
    (engine) => engine.unsynced(),
    // no copy, no queue: nothing waits
    () => 0,
  );

/**
 * Tells the owner when a newer build of Cache is deployed: the server's version.json is read when
 * the tab comes back and every hour. The toast waits while a note or doc is open or edits are
 * unsynced, as does another toast on screen. It is asked again when the open item closes, when the
 * other toast goes, on the next check, and at most hourly.
 */
export function useVersionPrompt(itemOpen: boolean): void {
  const open = useRef(itemOpen);
  open.current = itemOpen;
  const latest = useRef<string | null>(null);
  const offeredAt = useRef<number | null>(null);

  const offer = useCallback(async () => {
    const waiting = await unsynced();
    const now = Date.now();
    const facts = {
      mine: import.meta.env.VITE_BUILD_ID as string | undefined,
      latest: latest.current,
      itemOpen: open.current || hasOpenWork(),
      toastShowing: toastShowing(),
      unsynced: waiting,
      now,
      offeredAt: offeredAt.current,
    };
    if (!shouldOffer(facts)) return;
    offeredAt.current = now;
    toast('A new version of Cache is ready', {
      seconds: SHOWN_SECONDS,
      action: { label: 'Refresh', run: () => location.reload() },
    });
  }, []);

  const check = useCallback(async () => {
    latest.current = (await fetchLatestBuild()) ?? latest.current;
    await offer();
  }, [offer]);

  useEffect(() => {
    void check();
    const timer = setInterval(() => void check(), CHECK_EVERY_MS);
    const onVisible = () => document.visibilityState === 'visible' && void check();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [check]);

  // closing the note or doc is the moment a waiting offer fits
  useEffect(() => {
    if (!itemOpen) void offer();
  }, [itemOpen, offer]);
  useEffect(() => onOpenWorkReleased(() => void offer()), [offer]);
  const toastUp = useToast()?.open === true;
  useEffect(() => {
    if (!toastUp) void offer();
  }, [toastUp, offer]);
}
