import { turnToClipboard } from '@cache/core';
import { toast } from '../../lib/toast';
import { Icon } from '../../ui/Icon';
import { SaveButton } from './SaveButton';
import { toTurn, type TurnView } from './turnViews';

interface Props {
  view: TurnView;
  late: number | undefined;
  onStop: () => void;
  onRetry: () => void;
}

const lateStyle = (i: number | undefined) =>
  i === undefined ? undefined : ({ '--i': i } as React.CSSProperties);

export function AnswerActions({ view, late, onStop, onRetry }: Props) {
  const copy = () => {
    navigator.clipboard.writeText(turnToClipboard(toTurn(view))).then(
      () => toast('Answer copied'),
      () => undefined,
    );
  };
  if (view.state === 'running') {
    return (
      <div className="answer-acts">
        <button className="pill" onClick={onStop}>
          <Icon name="close" />
          Stop
        </button>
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
