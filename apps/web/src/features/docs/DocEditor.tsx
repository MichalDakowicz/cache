import { DocRow } from './DocRow';
import type { DocEditor as Editor } from './useDocEditor';

interface Props {
  editor: Editor;
  onLink: (title: string) => void;
}

/** The doc itself: every line as it reads, the one being edited as raw markdown. */
export function DocEditor({ editor, onLink }: Props) {
  const { lines, infos, edges, active } = editor;
  const block = infos[active]?.block ?? -1;
  return (
    <div
      className="prose"
      onMouseDown={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        editor.focusEnd();
      }}
    >
      {lines.map((text, i) => (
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
          onToggle={editor.toggle}
          onLink={onLink}
        />
      ))}
    </div>
  );
}
