import type { ReactNode } from 'react';

interface Props {
  title: ReactNode;
  hint?: ReactNode;
  children?: ReactNode;
  /** Extra classes of the row, e.g. `sub` for a row under another. */
  className?: string;
}

export function Row({ title, hint, children, className }: Props) {
  return (
    <div className={className ? `set ${className}` : 'set'}>
      <div className="grow">
        <p className="t">{title}</p>
        {hint && <p className="s">{hint}</p>}
      </div>
      {children}
    </div>
  );
}
