import type { Step } from './askSteps';
import { StepRow } from './StepRow';

export function Steps({ steps }: { steps: Step[] }) {
  if (!steps.length) return null;
  return (
    <div className="steps">
      {steps.map((s) => (
        <StepRow key={s.key} step={s} />
      ))}
    </div>
  );
}
