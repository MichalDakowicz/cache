import { useState } from 'react';
import { Icon } from '../../ui/Icon';
import { Spinner } from '../../ui/Spinner';
import type { Step } from './askSteps';

function Label({ step }: { step: Step }) {
  if (!step.mono) return <>{step.text}</>;
  const { before, name, after } = step.mono;
  return (
    <>
      {before}
      <span className="mono">{name}</span>
      {after}
    </>
  );
}

/**
 * One line of the checklist. A step with queries unfolds to them, one per line (plain text); a
 * tool step unfolds to its arguments and result in mono.
 */
export function StepRow({ step }: { step: Step }) {
  const [open, setOpen] = useState(false);
  const cls = step.kind === 'now' ? 'now' : step.kind === 'miss' ? 'miss' : undefined;
  const icon =
    step.kind === 'now' ? (
      <Spinner />
    ) : (
      <Icon name={step.icon ?? (step.kind === 'miss' ? 'search' : 'check')} />
    );
  const fold = step.queries?.length ? step.queries : step.lines?.length ? step.lines : null;
  if (!fold) {
    return (
      <div className={cls}>
        {icon}
        <span>
          <Label step={step} />
        </span>
      </div>
    );
  }
  return (
    <>
      <div className={cls}>
        {icon}
        <button className="step-fold" aria-expanded={open} onClick={() => setOpen(!open)}>
          <Label step={step} />
          <Icon name="chevron" />
        </button>
      </div>
      {open &&
        (step.lines ? (
          <p className="tool-out mono">
            {step.lines.map((l, i) => (
              <span key={i}>{l}</span>
            ))}
          </p>
        ) : (
          <ul className="think queries">
            {fold.map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ul>
        ))}
    </>
  );
}
