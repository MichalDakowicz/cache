import type { ReactNode } from 'react';
import { Switch } from '../../ui/Switch';

interface Props {
  label: string;
  hint?: ReactNode;
  on: boolean;
  onToggle: () => void;
  /** Dim and not clickable. */
  disabled?: boolean;
}

/** One labelled switch line of a popover. */
export function GenSwitchRow({ label, hint, on, onToggle, disabled }: Props) {
  return (
    <div className="pop-set" aria-disabled={disabled || undefined}>
      <span className="grow">
        {label}
        {hint && (
          <>
            {' '}
            <span className="s">{hint}</span>
          </>
        )}
      </span>
      <Switch label={label} on={on} disabled={disabled} onToggle={onToggle} />
    </div>
  );
}
