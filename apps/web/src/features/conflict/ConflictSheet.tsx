import { Scroller } from '../../ui/Scroller';
import type { SheetModel } from './sheetModel';
import { SheetFrame } from './SheetFrame';
import { keepBothLabel, keepMineLabel } from './sheetText';

interface Props {
  model: SheetModel;
  closing: boolean;
  onKeepMine: () => void;
  onKeepOther: () => void;
  onKeepBoth: () => void;
  /** Escape or the scrim: closes without a choice. */
  onDismiss: () => void;
}

export function ConflictSheet({
  model,
  closing,
  onKeepMine,
  onKeepOther,
  onKeepBoth,
  onDismiss,
}: Props) {
  return (
    <SheetFrame label="Edited in two places" closing={closing} onDismiss={onDismiss}>
      <h2>{model.heading}</h2>
      <p className="conflict-sub">{model.sub}</p>
      <Scroller hostClassName="diff" className="diff-list">
        {model.rows.map((row, i) => (
          <div key={i} className={row.kind === 'same' ? 'd-line' : `d-line ${row.kind}`}>
            <span className="d-who">{row.who}</span>
            <span className={row.done ? 'done-t' : undefined}>{row.text}</span>
          </div>
        ))}
      </Scroller>
      <div className="sheet-foot">
        <button className="pill ghost" onClick={onKeepMine}>
          {keepMineLabel}
        </button>
        <button className="pill ghost" onClick={onKeepOther}>
          {model.keepOther}
        </button>
        <span className="grow" />
        <button className="pill primary" onClick={onKeepBoth}>
          {keepBothLabel}
        </button>
      </div>
    </SheetFrame>
  );
}
