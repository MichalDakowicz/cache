import type { ReactNode } from 'react';

interface Props {
  label: string;
  /** Top-aligned rows hold tall values (notes). */
  top?: boolean;
  /** A line of hint or error may sit under the value; the value stays level with the label. */
  hinted?: boolean;
  children: ReactNode;
  acts?: ReactNode;
}

/** One labelled line of the detail, in reading and in editing alike. */
export function FieldRow({ label, top, hinted, children, acts }: Props) {
  return (
    <div className={top ? 'f top' : hinted ? 'f hinted' : 'f'}>
      <span className="label">{label}</span>
      {children}
      <span className="acts">{acts}</span>
    </div>
  );
}
