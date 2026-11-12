import { useState } from 'react';
import { Icon } from '../../ui/Icon';
import { Spinner } from '../../ui/Spinner';
import type { Step } from './askSteps';

/** One line of the checklist. A step with queries unfolds to them, one per line (plain text). */
export function StepRow({ step }: { step: Step }) {
  const [open, setOpen] = useState(false);
  const cls = step.kind === 'now' ? 'now' : step.kind === 'miss' ? 'miss' : undefined;
  const icon =
    step.kind === 'now' ? <Spinner /> : <Icon name={step.kind === 'miss' ? 'search' : 'check'} />;
  if (!step.queries?.length) {
    return (
      <div className={cls}>
        {icon}
        {step.text}
      </div>
    );
  }
  return (
    <>
      <div className={cls}>
        {icon}
        <button className="step-fold" aria-expanded={open} onClick={() => setOpen(!open)}>
          {step.text}
          <Icon name="chevron" />
        </button>
      </div>
      {open && (
        <ul className="think queries">
          {step.queries.map((q, i) => (
            <li key={i}>{q}</li>
          ))}
        </ul>
      )}
    </>
  );
}
