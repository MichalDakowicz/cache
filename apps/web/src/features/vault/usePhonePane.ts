import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react';
import { useAppEvent } from '../../lib/appEvents';
import { goBack, replaceHash, useNavLog } from '../../lib/nav';
import { overlayOpen } from '../../lib/overlays';
import { usePhone } from '../../lib/useMedia';
import { paneBackStep } from './backStep';

export type Pane = 'list' | 'detail';

interface Options {
  /** Something is open: a login or env file the address names, or a form. */
  open: boolean;
  /** The open login or file, so focus can go back to its row. */
  openId: string | null;
  /** The section's list address, `#/vault`. */
  listHash: string;
  host: RefObject<HTMLElement>;
  /** A form has its own Esc: it closes first. */
  busy?: boolean;
}

/**
 * On a phone the list and the open item take turns (CSS reads `data-pane`; from 600 px up the
 * attribute does nothing). The address decides which shows, so the browser's Back returns to the
 * list too. Coming back puts the page where the list was and focus on the row that was open.
 */
export function usePhonePane({ open, openId, listHash, host, busy = false }: Options) {
  const phone = usePhone();
  const pane: Pane = open ? 'detail' : 'list';
  const log = useNavLog();
  const kept = useRef(0);
  const last = useRef({ pane, id: openId });

  // the whole page scrolls as one, so the list's place is lost while the detail is showing
  useLayoutEffect(() => {
    const scroller = host.current?.closest<HTMLElement>('.cs');
    if (!phone || pane !== 'list' || !scroller) return;
    const keep = () => {
      kept.current = scroller.scrollTop;
    };
    scroller.addEventListener('scroll', keep, { passive: true });
    return () => scroller.removeEventListener('scroll', keep);
  }, [phone, pane, host]);

  useLayoutEffect(() => {
    const before = last.current;
    last.current = { pane, id: openId ?? before.id };
    if (!phone || before.pane === pane) return;
    const root = host.current;
    const scroller = root?.closest<HTMLElement>('.cs');
    if (scroller) scroller.scrollTop = pane === 'detail' ? 0 : kept.current;
    if (pane === 'detail') {
      // the row that was opened is hidden now: focus goes to the detail's heading, not to the body
      const at = document.activeElement;
      const lost = !at || at === document.body || root?.querySelector('.list')?.contains(at);
      if (lost) root?.querySelector<HTMLElement>('.pane-detail .page-title')?.focus();
    } else {
      const rows = [...(root?.querySelectorAll<HTMLElement>('.list .row') ?? [])];
      (rows.find((r) => r.dataset.id === before.id) ?? rows[0])?.focus({ preventScroll: true });
    }
  }, [pane, openId, phone, host]);

  const back = useCallback(() => {
    const step = paneBackStep(log, listHash);
    if (step === 'back') goBack();
    else if (step === 'list') replaceHash(listHash);
  }, [log, listHash]);

  useAppEvent('escape', () => {
    if (phone && open && !busy && !overlayOpen()) back();
  });

  return { pane, back, phone, listOnly: phone && pane === 'list' };
}
