import { useEffect, useMemo, useRef, useState } from 'react';
import { dotTarget, syncDot } from '@cache/core';
import { createDotTap } from '../../lib/dotTap';
import type { DockDotProps } from '../../ui/DockDot';
import { openNote } from '../notes/noteNav';
import { useSyncStatus } from './useSyncStatus';

/**
 * The dock's status dot: what it says (null when everything is synced), and what a tap does. The
 * first tap shows the caption, the second opens the first note in conflict, the refused note, or
 * Settings, where Connection is the first group.
 */
export function useStatusDot(openSettings: () => void): DockDotProps | null {
  const { status, waiting, refused, conflicted } = useSyncStatus();
  const dot = syncDot(status, waiting ?? status.pending);
  const [shown, setShown] = useState(false);

  const latest = useRef({ status, refused, conflicted, openSettings });
  latest.current = { status, refused, conflicted, openSettings };
  const tap = useMemo(
    () =>
      createDotTap(setShown, () => {
        const l = latest.current;
        const target = dotTarget(l.status, l.refused, l.conflicted);
        // only notes live on the phone: anything else is looked at in Settings
        if (target !== 'settings' && target.table === 'notes') openNote(target.id);
        else l.openSettings();
      }),
    [],
  );

  // a dot that went away takes its caption with it
  useEffect(() => {
    if (!dot) tap.hide();
  }, [dot === null, tap]);

  return dot ? { tone: dot.tone, caption: dot.label, shown, onPress: tap.tap } : null;
}
