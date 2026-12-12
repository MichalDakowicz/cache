import { useEffect, useMemo } from 'react';
import { listKept } from '@cache/core';
import { navigate } from '../../lib/nav';
import { useRoute } from '../../lib/useRoute';
import { Icon } from '../../ui/Icon';
import { useSyncStatus } from '../sync/useSyncStatus';
import { askKept } from './askActions';
import { askHash } from './askRoute';
import { discardRun, FIND_KEY, startRun, useRuns } from './askRuns';
import { runScope } from './askScope';
import { findHeader, searchedText, stepsOf } from './askSteps';
import { BackButton } from './BackButton';
import { useDefaultChatSettings } from './chatSettings';
import { OfflineStep } from './OfflineStep';
import { openSource } from './openSource';
import { noteSources, type AnySource } from './sources';
import { snippetLine } from './snippetText';
import { Steps } from './Steps';
import { useServerBack } from './useServerBack';
import { useSourceMonths } from './useSourceMonths';

const NONE: AnySource[] = [];
const MISS = stepsOf({ searched: null, sources: [], writing: null, running: false });

/** Find: points at notes and docs, writes nothing, is not saved as a chat. */
export function FindPage() {
  const run = useRuns().get(FIND_KEY);
  const settings = useDefaultChatSettings();
  const offline = useSyncStatus().status.offline;
  const back = useServerBack(offline, run?.state === 'needs-server');
  const { go } = useRoute();
  const found = useMemo(() => noteSources(run?.sources ?? NONE), [run?.sources]);
  const months = useSourceMonths(found);

  useEffect(() => {
    if (!run) navigate(askHash.empty());
  }, [run]);
  if (!run) return null;

  const retry = () =>
    startRun({
      key: FIND_KEY,
      chatId: null,
      position: 0,
      mode: 'find',
      question: run.question,
      settings,
      history: [],
      about: undefined,
      fresh: false,
      workspace: runScope(FIND_KEY),
    });
  const askNow = () => {
    const kept = listKept().find((k) => k.id === run.keptId);
    if (!kept) return;
    discardRun(FIND_KEY);
    void askKept(kept, settings);
  };

  if (run.state === 'needs-server') {
    return (
      <div className="ask ask-thread">
        <BackButton />
        <h1 className="q">{run.question}</h1>
        <OfflineStep back={back} onAskNow={askNow} />
      </div>
    );
  }

  return (
    <div className="ask ask-thread">
      <BackButton />
      <p className="label ask-find-label">Find</p>
      <h1 className="q">{run.question}</h1>
      {found.length > 0 && (
        <p className="page-meta ask-find-meta">
          {findHeader(found.length, run.meaning, run.local)}
        </p>
      )}
      {run.state === 'running' && run.searched !== null && (
        <Steps steps={[{ key: 'searched', kind: 'now', text: searchedText(run.searched) }]} />
      )}
      {run.sources?.length === 0 && <Steps steps={MISS} />}
      <div className="sources">
        {found.map((s, i) => (
          <button key={s.n} className="ask-row" onClick={() => openSource(s, go)}>
            <span className="mono-badge">
              <Icon name={s.kind === 'note' ? 'note' : 'doc'} />
            </span>
            <span className="grow">
              <span className="t">{s.title}</span>
              <span className="s ask-snip">
                <span className="ask-snip-text">{snippetLine(s.snippet)}</span>
                {months.get(s.id) && (
                  <span className="ask-snip-month">{` · ${months.get(s.id)}`}</span>
                )}
              </span>
            </span>
            {i === 0 && <span className="s">best match</span>}
          </button>
        ))}
      </div>
      {run.state === 'failed' && (
        <div className="answer-acts">
          <span className="hint error">The answer stopped.</span>
          <button className="pill" onClick={retry}>
            <Icon name="refresh" />
            Try again
          </button>
        </div>
      )}
      <p className="privacy">Find only points at things. Nothing is written.</p>
    </div>
  );
}
