import { findTables } from '../../lib/mdTable';
import { keepsSelection } from '../../lib/primaryButton';
import { DocRow } from './DocRow';
import { TableBlock } from './TableBlock';
import type { DocEditor as Editor } from './useDocEditor';

interface Props {
  editor: Editor;
  onLink: (title: string) => void;
}

/** The doc itself: every line as it reads, the one being edited as raw markdown. */
export function DocEditor({ editor, onLink }: Props) {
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
        editor.focusEnd();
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
          />
        );
      })}
    </div>
  );
}
