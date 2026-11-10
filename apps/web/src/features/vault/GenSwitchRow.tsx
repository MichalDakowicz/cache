import type { ReactNode } from 'react';

interface Props {
  label: string;
  hint?: ReactNode;
  on: boolean;
  onToggle: () => void;
}

/** One labelled switch line of a popover. */
export function GenSwitchRow({ label, hint, on, onToggle }: Props) {
  return (
    <div className="pop-set">
      <span className="grow">
        {label}
        {hint && (
          <>
            {' '}
            <span className="s">{hint}</span>
          </>
        )}
      </span>
      <button
        className="switch"
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={onToggle}
      />
    </div>
  );
}
