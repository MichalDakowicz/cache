import type { KeyboardEvent } from 'react';
import { Icon } from '../../ui/Icon';
import type { Cell } from './splitRows';

interface Props {
  cell: Cell;
  /** Whose text this is ("This computer"), so a box reads as "This computer: Coffee beans". */
  who: string;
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
export function SplitCell({ cell, who, off, onToggle }: Props) {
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
      aria-label={`${who}: ${cell.mark}${cell.text}`.trimEnd()}
      onClick={() => onToggle(pick)}
      onKeyDown={onKeyDown}
    >
      <Icon name="check" className="pick" />
      {text}
    </div>
  );
}
