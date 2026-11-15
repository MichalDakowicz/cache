import { listedSources } from '@cache/core';
import { useState } from 'react';
import { Answer } from './Answer';
import { AnswerActions, type ActsChip } from './AnswerActions';
import { ApproveCard } from './ApproveCard';
import { stepsOf } from './askSteps';
import { OfflineStep } from './OfflineStep';
import { EMPTY_RESEARCH, researchSteps } from './researchSteps';
import type { AnySource } from './sources';
import { SourceRows } from './SourceRows';
import { Steps } from './Steps';
import { ThinkFold } from './ThinkFold';
import { toolRows } from './toolSteps';
import type { TurnView } from './turnViews';

interface Props {
  view: TurnView;
  first: boolean;
  back: boolean;
  onOpen: (source: AnySource) => void;
  onStop: () => void;
  /** Allow once (true) or Deny (false) the call the turn waits on. */
  onDecide: (allow: boolean) => void;
  onRetry: () => void;
  onAskNow: () => void;
  /** Another answer is arriving in this chat. */
  busy?: boolean | undefined;
  /** The model chip's state, for the pill a research run shows while it streams. */
  chip: ActsChip;
}

/** One question and what came of it. The first is the page's h1, later ones h2. */
export function TurnBlock({
  view,
  first,
  back,
  busy,
  chip,
  onOpen,
  onStop,
  onDecide,
  onRetry,
  onAskNow,
}: Props) {
  // seen answering in this view: its sources and actions arrive with a fade
  const [wasLive] = useState(view.state === 'running');
  const running = view.state === 'running';
  const waiting = view.state === 'waiting';
  const Title = first ? 'h1' : 'h2';
  const research = view.mode === 'research';
  if (view.state === 'needs-server') {
    return (
      <>
        {research && first && <p className="label ask-mode-label">Research</p>}
        <Title className="q">{view.question}</Title>
        <OfflineStep back={back} onAskNow={onAskNow} disabled={busy} />
      </>
    );
  }
  const known = view.sourcesKnown ? view.sources : null;
  const tools = toolRows(view.tools, view.sources, view.calling);
  const steps = research
    ? researchSteps({
        searched: view.searched,
        sources: known,
        writing: view.writing,
        running,
        research: view.research ?? EMPTY_RESEARCH,
        tools,
        local: view.local,
      })
    : stepsOf({
        searched: view.searched,
        sources: known,
        writing: view.writing,
        running,
        tools,
        local: view.local,
      });
  const done = view.state === 'done' || view.state === 'stopped';
  const listed = listedSources(view);
  const showSources = done && listed.length > 0;
  // a research run learns about its web pages after the notes: it is only "not from notes" once writing
  const notFromNotes =
    view.sourcesKnown && view.sources.length === 0 && (view.answer || (running && !research));
  const late = (i: number) => (wasLive && done ? i : undefined);
  const sourcesClass = [late(0) === undefined ? '' : 'late', view.local ? 'after-mark' : '']
    .filter(Boolean)
    .join(' ');
  return (
    <>
      {research && first && <p className="label ask-mode-label">Research</p>}
      <Title className="q">{view.question}</Title>
      <Steps steps={steps} />
      {waiting && view.pending && (
        <ApproveCard
          call={view.pending}
          onAllow={() => onDecide(true)}
          onDeny={() => onDecide(false)}
        />
      )}
      {view.thinking && <ThinkFold text={view.thinking} seconds={view.thinkSeconds} />}
      {notFromNotes && <p className="label faint ask-unsourced">Not from your notes</p>}
      <Answer text={view.answer} sources={view.sources} caret={running} onCite={onOpen} />
      {view.local && done && view.answer && (
        <p className="label faint ask-local-mark">Answered on this computer</p>
      )}
      {showSources && (
        <div className={sourcesClass || undefined} style={{ '--i': 0 } as React.CSSProperties}>
          <SourceRows sources={listed} onOpen={onOpen} groups={research && view.local} />
        </div>
      )}
      <AnswerActions
        view={view}
        late={late(showSources ? 1 : 0)}
        chip={chip}
        onStop={onStop}
        onRetry={onRetry}
      />
    </>
  );
}
