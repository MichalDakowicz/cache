import { cellShown, splitTableRow, type Align } from '@cache/core';
import { isPrimary, keepsSelection } from '../../lib/primaryButton';
import type { EditHandlers } from './DocRow';
import { InlineText } from './InlineText';

interface Props {
  /** Raw lines of the table: header, separator, body rows. */
  lines: string[];
  /** Doc line index of the first one. */
  start: number;
  aligns: Align[];
  /** The line and cell being edited; -1 when the caret is elsewhere. */
  active: number;
  cell: number;
  /** The whole table is selected (it goes with the next Backspace or Delete). */
  selected: boolean;
  edit: EditHandlers;
  onActivate: (row: number, col: number) => void;
  onLink: (title: string) => void;
}

/** A table as a grid. The cell being edited holds its raw text; a click puts the caret in a cell. */
export function TableBlock({
  lines,
  start,
  aligns,
  active,
  cell,
  selected,
  edit,
  onActivate,
  onLink,
}: Props) {
  const rows = lines.map((line, i) => ({ row: start + i, cells: splitTableRow(line), line }));
  const [head, , ...body] = rows;
  const slot = (row: number, i: number, th: boolean) => {
    const r = rows[row - start]!;
    const c = r.cells[i];
    const Tag = th ? 'th' : 'td';
    const on = row === active && i === cell;
    const go = (e: React.MouseEvent) => {
      // a right-click on selected text must not focus the cell: that would drop the selection
      if (keepsSelection(e)) return e.preventDefault();
      if (on) return;
      const link = (e.target as HTMLElement).closest<HTMLElement>('[data-link]');
      e.preventDefault();
      if (link) {
        if (isPrimary(e)) onLink(link.dataset.link ?? '');
      } else onActivate(row, c?.to ?? r.line.length);
    };
    return (
      <Tag
        key={i}
        style={aligns[i] ? { textAlign: aligns[i] } : undefined}
        tabIndex={row === start && i === 0 && active < 0 ? 0 : undefined}
        onFocus={(e) => e.target === e.currentTarget && onActivate(row, c?.to ?? r.line.length)}
        onMouseDown={go}
      >
        {on ? (
          <div
            ref={edit.ref}
            className="ed"
            contentEditable="plaintext-only"
            spellCheck={false}
            onKeyDown={edit.onKeyDown}
            onInput={edit.onInput}
            onPaste={edit.onPaste}
            onBlur={edit.onBlur}
          />
        ) : (
          <InlineText text={cellShown(c?.text ?? '')} from={0} />
        )}
      </Tag>
    );
  };
  return (
    <div className={selected ? 'tbl sel' : 'tbl'} data-row={start}>
      <table aria-label={selected ? 'Table, selected' : undefined}>
        <thead>
          <tr>{aligns.map((_, i) => slot(head!.row, i, true))}</tr>
        </thead>
        <tbody>
          {body.map((r) => (
            <tr key={r.row}>{aligns.map((_, i) => slot(r.row, i, false))}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
