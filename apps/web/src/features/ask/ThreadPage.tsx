import { useEffect, useMemo, useRef, useState } from 'react';
import { listKept, type AskMode } from '@cache/core';
import { navigate } from '../../lib/nav';
import { useRoute } from '../../lib/useRoute';
import { useSyncStatus } from '../sync/useSyncStatus';
import { askKept, decideTurn, retryTurn, sendQuestion } from './askActions';
import { askHash } from './askRoute';
import { discardRun, runsOf, stopRun, stopWaitingTurn, useRuns } from './askRuns';
import { AskBox } from './AskBox';
import { BackButton } from './BackButton';
import { chatSettingsChanged, useChatSettings, type ChatSettings } from './chatSettings';
import { openSource } from './openSource';
import { isWeb, openWeb, type AnySource } from './sources';
import { usePendingIds } from './usePendingIds';
import { TurnBlock } from './TurnBlock';
import { mergeTurns, type TurnView } from './turnViews';
import { useChat } from './useChat';
import { useServerBack } from './useServerBack';

export function ThreadPage({ chatId }: { chatId: string }) {
  const { chat, status } = useChat(chatId);
  const runs = useRuns();
  const mine = useMemo(() => runsOf(chatId), [runs, chatId]);
  const live = usePendingIds(chat);
  const turns = useMemo(() => mergeTurns(chat, mine, live), [chat, mine, live]);
  const [settings, setEdited] = useChatSettings(chat ?? undefined);
  const setSettings = (next: ChatSettings) => {
    chatSettingsChanged(chatId, settings, next);
    setEdited(next);
  };
  // follow-ups in a research chat are research until the person picks another mode
  const [picked, setPicked] = useState<AskMode | null>(null);
  const mode = picked ?? (turns[0]?.mode === 'research' ? 'research' : 'ask');
  const offline = useSyncStatus().status.offline;
  const back = useServerBack(
    offline,
    turns.some((t) => t.state === 'needs-server'),
  );
  const { go } = useRoute();
  const busy = turns.some((t) => t.state === 'running');

  useEffect(() => {
    if (status === 'gone' && !mine.length) navigate(askHash.empty());
  }, [status, mine.length]);

  // a follow-up brings its question to the top; the first load stays where it is
  const count = useRef(turns.length);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (turns.length > count.current && count.current > 0) {
      end.current?.previousElementSibling?.scrollIntoView({ block: 'start' });
    }
    count.current = turns.length;
  }, [turns.length]);

  // a tool result is text only: it opens nothing
  const open = (s: AnySource) => {
    if (isWeb(s)) openWeb(s);
    else if (s.kind !== 'tool') openSource(s, go);
  };
  const stop = (t: TurnView) =>
    t.state === 'waiting' ? stopWaitingTurn(chatId, t) : stopRun(t.key);
  const askNow = (keptId: string | null, key: string) => {
    const kept = listKept().find((k) => k.id === keptId);
    if (!kept) return;
    discardRun(key);
    void askKept(kept, settings);
  };

  return (
    <div className="ask ask-thread">
      <BackButton />
      {turns.map((t, i) => (
        <div key={t.key} className="turn">
          <TurnBlock
            view={t}
            first={i === 0}
            back={back}
            busy={busy}
            chip={{ settings, onSettings: setSettings, offline }}
            onOpen={open}
            onStop={() => stop(t)}
            onDecide={(allow) => decideTurn(t, chatId, settings, allow)}
            onRetry={() => retryTurn(t, chatId, turns, settings)}
            onAskNow={() => askNow(t.keptId, t.key)}
          />
        </div>
      ))}
      <div ref={end} />
      <AskBox
        follow
        placeholder="Follow up…"
        mode={mode}
        onMode={setPicked}
        settings={settings}
        onSettings={setSettings}
        offline={offline}
        busy={busy}
        onSend={(q) => void sendQuestion({ q, mode, settings, chatId, turns, offline })}
      />
    </div>
  );
}
