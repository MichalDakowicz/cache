import { useEffect, useState } from 'react';
import { listKept } from '@cache/core';
import { navigate } from '../../lib/nav';
import { useSyncStatus } from '../sync/useSyncStatus';
import { askKept } from './askActions';
import { useRuns } from './askRuns';
import { askHash } from './askRoute';
import { BackButton } from './BackButton';
import { useDefaultChatSettings } from './chatSettings';
import { OfflineStep } from './OfflineStep';
import { useServerBack } from './useServerBack';

/** A question kept on this device until the server can be asked. */
export function KeptPage({ id }: { id: string }) {
  const [kept] = useState(() => listKept().find((k) => k.id === id) ?? null);
  const settings = useDefaultChatSettings();
  const offline = useSyncStatus().status.offline;
  const back = useServerBack(offline, kept !== null);
  const runs = useRuns();
  const busy = [...runs.values()].some(
    (r) => r.chatId !== null && r.chatId === kept?.chatId && r.state === 'running',
  );

  useEffect(() => {
    if (!kept) navigate(askHash.empty());
  }, [kept]);
  if (!kept) return null;

  return (
    <div className="ask ask-thread">
      <BackButton />
      <h1 className="q">{kept.q}</h1>
      <OfflineStep
        back={back}
        disabled={busy}
        onAskNow={() => void askKept(kept, settings, true)}
      />
    </div>
  );
}
