import type { KeyboardEvent } from 'react';
import type { Cell } from './splitRows';

interface Props {
  cell: Cell;
  /** The side is left out of the result. */
  off: boolean;
  onToggle: (pick: string) => void;
}

const classOf = (cell: Cell, off: boolean): string =>
  [
    'sc-row',
    cell.shape === 'heading' ? (cell.mark === '#' ? 'h1' : 'h') : cell.shape,
    cell.done ? 'done' : '',
    cell.kind === 'same' ? '' : cell.kind,
    off ? 'off' : '',
  ]
    .filter(Boolean)
    .join(' ');

/** One side of one row: a changed line is a checkbox that takes it in or out of the result. */
export function SplitCell({ cell, off, onToggle }: Props) {
  if (cell.kind === 'gap') return <div className="sc-row gap" aria-hidden="true" />;
  const text = (
    <>
      {cell.mark && <span className="md">{cell.mark}</span>}
      {cell.text || '​'}
    </>
  );
  const pick = cell.pick;
  if (pick === null) return <div className={classOf(cell, false)}>{text}</div>;

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    onToggle(pick);
  };
  return (
    <div
      className={classOf(cell, off)}
      role="checkbox"
      tabIndex={0}
      aria-checked={!off}
      onClick={() => onToggle(pick)}
      onKeyDown={onKeyDown}
    >
      <svg className="pick" viewBox="0 0 24 24" aria-hidden="true">
        <path d="m5 12.5 4.5 4.5L19 7.5" />
      </svg>
      {text}
    </div>
  );
}
