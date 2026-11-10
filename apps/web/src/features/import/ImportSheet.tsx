import { useEffect, useRef } from 'react';
import type { CheckedLogin } from '@cache/core';
import { Scroller } from '../../ui/Scroller';
import { focusInto, trapTab } from '../../lib/trapTab';
import { lineOf, newCount, sheetTitle } from './importText';
import '../../styles.import.css';

interface Props {
  rows: CheckedLogin[];
  onCancel: () => void;
  onImport: () => void;
}

export function ImportSheet({ rows, onCancel, onImport }: Props) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (box.current) focusInto(box.current);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      onCancel();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [onCancel]);

  return (
    <>
      <div className="scrim show" onClick={onCancel} />
      <div
        ref={box}
        className="sheet conflict"
        role="dialog"
        aria-modal="true"
        aria-label={sheetTitle(rows)}
        tabIndex={-1}
        onKeyDown={(e) => box.current && trapTab(e, box.current)}
      >
        <h2>{sheetTitle(rows)}</h2>
        <Scroller hostClassName="import-host" className="import-list">
          <ul>
            {rows.map((row, i) => (
              <li key={i} className={row.duplicate ? 'dup' : undefined}>
                {lineOf(row)}
              </li>
            ))}
          </ul>
        </Scroller>
        <div className="sheet-foot">
          <button className="pill ghost" onClick={onCancel}>
            Cancel
          </button>
          <span className="grow" />
          <button className="pill primary" disabled={newCount(rows) === 0} onClick={onImport}>
            Import
          </button>
        </div>
      </div>
    </>
  );
}
