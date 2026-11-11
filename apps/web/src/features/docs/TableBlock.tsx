import { cellShown, splitRow, type Align } from '../../lib/mdTable';
import { InlineText } from './InlineText';

interface Props {
  /** Raw lines of the table: header, separator, body rows. */
  lines: string[];
  /** Doc line index of the first one. */
  start: number;
  aligns: Align[];
  onActivate: (row: number, col: number) => void;
  onLink: (title: string) => void;
}

const style = (a: Align) => (a ? { textAlign: a } : undefined);

/** A table as it reads: a quiet grid. A click puts the caret in the raw row, at the cell. */
export function TableBlock({ lines, start, aligns, onActivate, onLink }: Props) {
  const rows = lines.map((line, i) => ({ row: start + i, cells: splitRow(line) }));
  const [head, , ...body] = rows;
  const go = (e: React.MouseEvent, row: number, at: number) => {
    const link = (e.target as HTMLElement).closest<HTMLElement>('[data-link]');
    e.preventDefault();
    if (link) onLink(link.dataset.link ?? '');
    else onActivate(row, at);
  };
  const cell = (row: number, i: number, c: { text: string; to: number }, th: boolean) => {
    const Tag = th ? 'th' : 'td';
    return (
      <Tag key={i} style={style(aligns[i] ?? null)} onMouseDown={(e) => go(e, row, c.to)}>
        <InlineText text={cellShown(c.text)} from={0} />
      </Tag>
    );
  };
  return (
    <div className="tbl" data-row={start}>
      <table>
        <thead>
          <tr>{head?.cells.map((c, i) => cell(head.row, i, c, true))}</tr>
        </thead>
        <tbody>
          {body.map((r) => (
            <tr key={r.row}>
              {aligns.map((_, i) => {
                const c = r.cells[i] ?? { text: '', to: lines[r.row - start]!.length };
                return cell(r.row, i, c, false);
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
