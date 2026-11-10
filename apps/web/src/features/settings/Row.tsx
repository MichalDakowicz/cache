import type { ReactNode } from 'react';

interface Props {
  title: ReactNode;
  hint?: ReactNode;
  children?: ReactNode;
}

export function Row({ title, hint, children }: Props) {
  return (
    <div className="set">
      <div className="grow">
        <p className="t">{title}</p>
        {hint && <p className="s">{hint}</p>}
      </div>
      {children}
    </div>
  );
}
