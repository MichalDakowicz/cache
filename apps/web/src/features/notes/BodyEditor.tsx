import { isList, markers, ruleRows } from '@cache/core';
import { keepsSelection } from '../../lib/primaryButton';
import type { BodyEditor as Editor } from './useBodyEditor';

interface Props {
  editor: Editor;
  placeholder?: string;
}

/** The body of a note: checklist lines as real checkboxes, bullets as dots, numbers and letters, everything else plain. */
export function BodyEditor({ editor, placeholder }: Props) {
  const single = editor.rows.length === 1;
  const labels = markers(editor.rows);
  const rules = ruleRows(editor.rows);
  return (
    <div
      ref={editor.box}
      className="rows"
      onMouseDown={(e) => {
        if (e.target !== e.currentTarget) return editor.press(e);
        if (keepsSelection(e)) return;
        e.preventDefault();
        editor.focus('end');
      }}
    >
      {editor.rows.map((row, i) => (
        <div
          key={row.id}
          className={`row${row.check ? ' check' : ''}${row.done ? ' done' : ''}${rules[i] ? ' rule' : ''}`}
          style={row.level ? ({ '--level': row.level } as React.CSSProperties) : undefined}
        >
          {row.check && (
            <button
              type="button"
              className="box"
              role="checkbox"
              aria-checked={row.done}
              tabIndex={-1}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor.toggle(row.id)}
            />
          )}
          {row.bullet && <span className="dot" aria-hidden />}
          {row.ordered && (
            <span className="num" aria-hidden>
              {labels[i]}.
            </span>
          )}
          <div
            ref={editor.register(row.id)}
            className="rt"
            contentEditable="plaintext-only"
            suppressContentEditableWarning
            spellCheck={false}
            data-placeholder={single && !isList(row) ? placeholder : undefined}
            onKeyDown={(e) => editor.onKeyDown(e, row.id)}
            onInput={(e) => editor.onInput(e, row.id)}
            onPaste={(e) => editor.onPaste(e, row.id)}
            onCompositionStart={editor.onCompositionStart}
            onCompositionEnd={(e) => editor.onCompositionEnd(e, row.id)}
          />
        </div>
      ))}
    </div>
  );
}
