import { Icon } from '../../ui/Icon';
import { Spinner } from '../../ui/Spinner';
import type { Step } from './askSteps';

export function Steps({ steps }: { steps: Step[] }) {
  if (!steps.length) return null;
  return (
    <div className="steps">
      {steps.map((s) => (
        <div
          key={s.text}
          className={s.kind === 'now' ? 'now' : s.kind === 'miss' ? 'miss' : undefined}
        >
          {s.kind === 'now' ? <Spinner /> : <Icon name={s.kind === 'miss' ? 'search' : 'check'} />}
          {s.text}
        </div>
      ))}
    </div>
  );
}
