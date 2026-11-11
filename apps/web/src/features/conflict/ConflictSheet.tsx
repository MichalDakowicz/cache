import { useEffect, useLayoutEffect, useRef } from 'react';
import { Scroller } from '../../ui/Scroller';
import { focusInto, trapTab } from '../../lib/trapTab';
import { animateIn, animateOut } from './motion';
import type { SheetModel } from './sheetModel';
import { keepBothLabel, keepMineLabel } from './sheetText';
import '../../styles.conflict.css';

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
  const box = useRef<HTMLDivElement>(null);
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;

  useLayoutEffect(() => {
    const from = document.activeElement;
    if (box.current) {
      animateIn(box.current);
      focusInto(box.current);
    }
    return () => {
      if (from instanceof HTMLElement && from.isConnected) from.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    if (closing && box.current) animateOut(box.current);
  }, [closing]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      dismiss.current();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, []);

  return (
    <>
      <div className={closing ? 'scrim' : 'scrim show'} onClick={onDismiss} />
      <div
        ref={box}
        className={closing ? 'sheet conflict closing' : 'sheet conflict'}
        role="dialog"
        aria-modal="true"
        aria-label="Edited in two places"
        tabIndex={-1}
        onKeyDown={(e) => box.current && trapTab(e, box.current)}
      >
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
      </div>
    </>
  );
}
