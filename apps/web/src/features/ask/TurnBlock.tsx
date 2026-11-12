import { useState } from 'react';
import type { Source } from '@cache/core';
import { Answer } from './Answer';
import { AnswerActions } from './AnswerActions';
import { stepsOf } from './askSteps';
import { OfflineStep } from './OfflineStep';
import { SourceRows } from './SourceRows';
import { Steps } from './Steps';
import { ThinkFold } from './ThinkFold';
import type { TurnView } from './turnViews';

interface Props {
  view: TurnView;
  first: boolean;
  back: boolean;
  onOpen: (source: Source) => void;
  onStop: () => void;
  onRetry: () => void;
  onAskNow: () => void;
  /** Another answer is arriving in this chat. */
  busy?: boolean | undefined;
}

/** One question and what came of it. The first is the page's h1, later ones h2. */
export function TurnBlock({ view, first, back, busy, onOpen, onStop, onRetry, onAskNow }: Props) {
  // seen answering in this view: its sources and actions arrive with a fade
  const [wasLive] = useState(view.state === 'running');
  const running = view.state === 'running';
  const Title = first ? 'h1' : 'h2';
  if (view.state === 'needs-server') {
    return (
      <>
        <Title className="q">{view.question}</Title>
        <OfflineStep back={back} onAskNow={onAskNow} disabled={busy} />
      </>
    );
  }
  const steps = stepsOf({
    searched: view.searched,
    sources: view.sourcesKnown ? view.sources : null,
    writing: view.writing,
    running,
  });
  const done = view.state === 'done' || view.state === 'stopped';
  const showSources = done && view.sources.length > 0;
  const notFromNotes = view.sourcesKnown && view.sources.length === 0 && (view.answer || running);
  const late = (i: number) => (wasLive && done ? i : undefined);
  return (
    <>
      <Title className="q">{view.question}</Title>
      <Steps steps={steps} />
      {view.thinking && <ThinkFold text={view.thinking} seconds={view.thinkSeconds} />}
      {notFromNotes && <p className="label faint ask-unsourced">Not from your notes</p>}
      <Answer text={view.answer} sources={view.sources} caret={running} onCite={onOpen} />
      {showSources && (
        <div
          className={late(0) === undefined ? undefined : 'late'}
          style={{ '--i': 0 } as React.CSSProperties}
        >
          <SourceRows sources={view.sources} onOpen={onOpen} />
        </div>
      )}
      <AnswerActions
        view={view}
        late={late(showSources ? 1 : 0)}
        onStop={onStop}
        onRetry={onRetry}
      />
    </>
  );
}
