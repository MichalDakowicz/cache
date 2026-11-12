import { turnToClipboard } from '@cache/core';
import { toast } from '../../lib/toast';
import { Icon } from '../../ui/Icon';
import type { ChatSettings } from './chatSettings';
import { ModelPill } from './ModelPill';
import { SaveButton } from './SaveButton';
import { toTurn, type TurnView } from './turnViews';

/** The chat's model settings, for the pill beside Stop. */
export interface ActsChip {
  settings: ChatSettings;
  onSettings: (next: ChatSettings) => void;
  offline: boolean;
}

interface Props {
  view: TurnView;
  late: number | undefined;
  chip: ActsChip;
  onStop: () => void;
  onRetry: () => void;
}

const lateStyle = (i: number | undefined) =>
  i === undefined ? undefined : ({ '--i': i } as React.CSSProperties);

export function AnswerActions({ view, late, chip, onStop, onRetry }: Props) {
  const copy = () => {
    navigator.clipboard.writeText(turnToClipboard(toTurn(view))).then(
      () => toast('Answer copied'),
      () => undefined,
    );
  };
  // while a call waits for the OK, Stop is Deny: the card above carries the choice
  if (view.state === 'running' || view.state === 'waiting') {
    return (
      <div className="answer-acts">
        <button className="pill" onClick={onStop}>
          <Icon name="close" />
          Stop
        </button>
        {view.mode === 'research' && (
          <ModelPill value={chip.settings} onChange={chip.onSettings} offline={chip.offline} />
        )}
      </div>
    );
  }
  if (view.state === 'failed') {
    return (
      <div className="answer-acts">
        <span className="hint error">The answer stopped.</span>
        <button className="pill" onClick={onRetry}>
          <Icon name="refresh" />
          Try again
        </button>
      </div>
    );
  }
  return (
    <div className={`answer-acts${late === undefined ? '' : ' late'}`} style={lateStyle(late)}>
      <SaveButton turn={toTurn(view)} primary />
      <button className="pill ghost" onClick={copy}>
        <Icon name="copy" />
        Copy
      </button>
      <button className="pill ghost" onClick={onRetry}>
        <Icon name="refresh" />
        Try again
      </button>
    </div>
  );
}
