import type { ReactNode } from 'react';

interface Props {
  label: string;
  /** Top-aligned rows hold tall values (notes). */
  top?: boolean;
  children: ReactNode;
  acts?: ReactNode;
}

/** One labelled line of the detail, in reading and in editing alike. */
export function FieldRow({ label, top, children, acts }: Props) {
  return (
    <div className={top ? 'f top' : 'f'}>
      <span className="label">{label}</span>
      {children}
      <span className="acts">{acts}</span>
    </div>
  );
}
