import { parseImageLine } from '@cache/core';
import { findTables } from '../../lib/mdTable';
import { keepsSelection } from '../../lib/primaryButton';
import { DocRow } from './DocRow';
import { nearestRow, tableEnd, type RowBox } from './nearestRow';
import { TableBlock } from './TableBlock';
import type { DocEditor as Editor } from './useDocEditor';
import type { DocImageRows } from './useDocImages';

interface Props {
  editor: Editor;
  onLink: (title: string) => void;
  images: DocImageRows;
}

/** The doc itself: every line as it reads, the one being edited as raw markdown. */
export function DocEditor({ editor, onLink, images }: Props) {
  const { lines, infos, edges, active } = editor;
  const block = infos[active]?.block ?? -1;
  const tables = new Map(
    findTables(
      lines,
      infos.map((i) => i.kind === 'table' || i.kind === 'p'),
    ).map((t) => [t.start, t]),
  );
  return (
    <div
      ref={editor.prose}
      className="prose"
      onMouseDownCapture={(e) => !keepsSelection(e) && editor.deselect()}
      onMouseDown={(e) => {
        if (keepsSelection(e) || e.target !== e.currentTarget) return;
        e.preventDefault();
        const boxes: RowBox[] = [];
        for (const el of e.currentTarget.querySelectorAll<HTMLElement>(':scope > [data-row]')) {
          if (el.getClientRects().length === 0) continue; // a hidden code fence has no box
          const { top, bottom } = el.getBoundingClientRect();
          boxes.push({ row: Number(el.dataset.row), top, bottom });
        }
        const hit = nearestRow(boxes, e.clientY);
        const below = hit && infos[hit.row]?.kind === 'image' && e.clientY > hit.bottom;
        if (!hit || below) return editor.focusEnd();
        if (e.clientY < hit.top) return editor.activate(hit.row, 0);
        const table = tables.get(hit.row);
        const at = table ? tableEnd(lines, table) : { row: hit.row, col: lines[hit.row]?.length ?? 0 };
        editor.activate(at.row, at.col);
      }}
    >
      {lines.map((text, i) => {
        const t = infos[i]!.table;
        if (t >= 0) {
          const span = tables.get(t);
          return span && i === t ? (
            <TableBlock
              key={i}
              lines={lines.slice(span.start, span.end)}
              start={span.start}
              aligns={span.aligns}
              active={active}
              cell={editor.cell}
              selected={editor.selected === span.start}
              edit={editor.edit}
              onActivate={editor.activate}
              onLink={onLink}
            />
          ) : null;
        }
        return (
          <DocRow
            key={i}
            index={i}
            text={text}
            info={infos[i]!}
            active={i === active}
            reveal={block >= 0 && infos[i]!.block === block}
            edge={edges[i] ?? ''}
            edit={editor.edit}
            onActivate={editor.activate}
            onPress={editor.press}
            onToggle={editor.toggle}
            onLink={onLink}
            {...(infos[i]!.kind === 'image' && {
              images,
              grow: images.fresh.has(parseImageLine(text)?.id ?? ''),
            })}
          />
        );
      })}
    </div>
  );
}
