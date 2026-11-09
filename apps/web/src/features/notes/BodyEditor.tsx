import type { BodyEditor as Editor } from './useBodyEditor';

interface Props {
  editor: Editor;
  placeholder?: string;
}

/** The body of a note: checklist lines as real checkboxes, everything else as plain text rows. */
export function BodyEditor({ editor, placeholder }: Props) {
  const single = editor.rows.length === 1;
  return (
    <div
      className="rows"
      onMouseDown={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        editor.focus('end');
      }}
    >
      {editor.rows.map((row) => (
        <div key={row.id} className={`row${row.check ? ' check' : ''}${row.done ? ' done' : ''}`}>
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
          <div
            ref={editor.register(row.id)}
            className="rt"
            contentEditable="plaintext-only"
            suppressContentEditableWarning
            spellCheck={false}
            data-placeholder={single && !row.check ? placeholder : undefined}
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
