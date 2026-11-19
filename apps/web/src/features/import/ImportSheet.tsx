import { useEffect, useRef } from 'react';
import { isContextMenuOpen } from '../../ui/menuStore';
import { Scroller } from '../../ui/Scroller';
import { focusInto, trapTab } from '../../lib/trapTab';
import type { SheetModel } from './importText';
import '../../styles.import.css';

interface Props extends SheetModel {
  onCancel: () => void;
  onImport: () => void;
}

export function ImportSheet({ title, rows, notes, canImport, onCancel, onImport }: Props) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (box.current) focusInto(box.current);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || isContextMenuOpen()) return;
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
        aria-label={title}
        tabIndex={-1}
        onKeyDown={(e) => box.current && trapTab(e, box.current)}
      >
        <h2>{title}</h2>
        <Scroller hostClassName="import-host" className="import-list">
          <ul>
            {rows.map((row, i) => (
              <li key={i} className={row.duplicate ? 'dup' : undefined}>
                {row.line}
              </li>
            ))}
          </ul>
        </Scroller>
        {notes.map((line) => (
          <p key={line} className="import-note">
            {line}
          </p>
        ))}
        <div className="sheet-foot">
          <button className="pill ghost" onClick={onCancel}>
            Cancel
          </button>
          <span className="grow" />
          <button className="pill primary" disabled={!canImport} onClick={onImport}>
            Import
          </button>
        </div>
      </div>
    </>
  );
}
